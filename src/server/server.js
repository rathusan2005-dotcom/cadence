/**
 * 🎵 Cadence — Real-time HTTP + WebSocket Server
 * High-performance, zero-latency state broadcaster & remote control server.
 */

import http from 'node:http';
import { URL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
import { WebSocketServer, WebSocket } from 'ws';
import {
  APP_VERSION,
  isMusicRunning,
  getState,
  executeAction,
  getArtwork,
  getPlaylistArtwork,
  getPlaylists,
  getPlaylistTracks,
  getRecentTracks,
  getAlbumTracks,
  getUpcoming,
  getOutputs,
  setAirPlayDevice,
  setSystemOutput,
  onPlayerInfo,
  shutdownBridge,
  getBridgeDiagnostics
} from '../engine/bridge.js';
import * as queue from '../engine/queue.js';

export const DEFAULT_PORT = 4000;
const TICK_INTERVAL_MS = 500;
const FORCE_SYNC_INTERVAL_MS = 5000;

// Dark vinyl SVG fallback when track has no album art
const VINYL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="100%" height="100%">
  <defs>
    <radialGradient id="vinylGrad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1c1c1e"/>
      <stop offset="40%" stop-color="#121214"/>
      <stop offset="70%" stop-color="#2c2c2e"/>
      <stop offset="90%" stop-color="#121214"/>
      <stop offset="100%" stop-color="#0a0a0c"/>
    </radialGradient>
    <radialGradient id="labelGrad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ff3b30"/>
      <stop offset="100%" stop-color="#d70015"/>
    </radialGradient>
  </defs>
  <rect width="500" height="500" fill="#000" rx="32"/>
  <circle cx="250" cy="250" r="230" fill="url(#vinylGrad)" stroke="#3a3a3c" stroke-width="2"/>
  <circle cx="250" cy="250" r="200" fill="none" stroke="#252528" stroke-width="1.5" stroke-dasharray="4 8"/>
  <circle cx="250" cy="250" r="170" fill="none" stroke="#2c2c30" stroke-width="1.5"/>
  <circle cx="250" cy="250" r="140" fill="none" stroke="#252528" stroke-width="1.5" stroke-dasharray="6 6"/>
  <circle cx="250" cy="250" r="110" fill="none" stroke="#2c2c30" stroke-width="1.5"/>
  <circle cx="250" cy="250" r="80" fill="url(#labelGrad)"/>
  <circle cx="250" cy="250" r="16" fill="#000"/>
  <circle cx="250" cy="250" r="6" fill="#fff" opacity="0.9"/>
  <text x="250" y="225" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="14" font-weight="700" fill="#fff" text-anchor="middle" letter-spacing="2">CADENCE</text>
  <text x="250" y="285" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="11" font-weight="500" fill="#ffccd5" text-anchor="middle" letter-spacing="1">NO ARTWORK</text>
</svg>`;

let serverInstance = null;
let wssInstance = null;
let tickerTimer = null;
let unsubscribePlayerInfo = null;
let lastKnownState = null;
let lastBroadcastTimestamp = 0;
let tickBusy = false;
let tickPending = false;
let advancing = false;
const END_WINDOW_SECONDS = 4;

/**
 * True when the previously playing track was within the end window and the player
 * has since moved to another track (or stopped) — i.e. it finished, not a mid-song switch.
 */
function trackEndedNaturally(prev, next) {
  if (!prev || !next || prev.playerState !== 'playing' || !prev.track) return false;
  const remaining = (prev.track.duration || 0) - (prev.position || 0);
  if (remaining > END_WINDOW_SECONDS) return false;
  return next.playerState === 'stopped' || next.track?.id !== prev.track.id;
}

/**
 * Play the head of the priority queue. Guarded against concurrent/double triggers.
 * Unplayable items are dropped so the queue can never get stuck.
 */
async function playQueueHead() {
  if (advancing) return false;
  advancing = true;
  try {
    const head = queue.peek();
    if (!head) return false;
    let ok = false;
    try {
      const res = await executeAction('playTrack', { trackId: head.id });
      ok = Boolean(res.success);
    } catch (err) {
      console.error('[Cadence Queue] advance failed:', err.message);
    }
    queue.removeItem(head.qid);
    return ok;
  } finally {
    advancing = false;
  }
}

/**
 * Execute an action; 'next' consumes the priority queue first when it has items.
 */
async function runAction(action, payload) {
  if (action === 'next' && queue.peek()) {
    const ok = await playQueueHead();
    if (ok) return { success: true, fromQueue: true };
  }
  return executeAction(action, payload);
}

/**
 * Determine if the playback state has meaningfully changed since last broadcast.
 */
function hasStateChanged(prev, next) {
  if (!prev || !next) return true;
  if (prev.isRunning !== next.isRunning) return true;
  if (prev.playerState !== next.playerState) return true;
  if (prev.track?.id !== next.track?.id) return true;
  if (prev.volume !== next.volume) return true;
  if (prev.shuffle !== next.shuffle) return true;
  if (prev.repeat !== next.repeat) return true;
  if (prev.currentPlaylist !== next.currentPlaylist) return true;

  // Check for seek/jump (> 1.5s difference from expected linear playback)
  if (prev.playerState === 'playing' && next.playerState === 'playing') {
    const elapsedReal = (next.timestamp - prev.timestamp) / 1000;
    const elapsedTrack = next.position - prev.position;
    if (Math.abs(elapsedTrack - elapsedReal) > 1.5) {
      return true;
    }
  }

  return false;
}

/**
 * Broadcast payload to all active WebSocket clients.
 */
export function broadcast(payload) {
  if (!wssInstance) return;
  const msg = typeof payload === 'string' ? payload : JSON.stringify(payload);
  for (const client of wssInstance.clients) {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(msg);
      } catch (err) {
        console.error('Failed to send to client:', err);
      }
    }
  }
}

/**
 * True when at least one WebSocket client is open.
 */
function hasOpenClients() {
  if (!wssInstance) return false;
  for (const client of wssInstance.clients) {
    if (client.readyState === WebSocket.OPEN) return true;
  }
  return false;
}

/**
 * Background ticker is only needed when either a phone client is connected
 * or the priority queue has items waiting for track-end auto-advance.
 */
function hasActiveConsumers() {
  return hasOpenClients() || Boolean(queue.peek());
}

/**
 * Single state refresh + broadcast + priority-queue auto-advance pass.
 * @param {boolean} forceBroadcast
 */
async function runTick(forceBroadcast = false) {
  if (tickBusy) {
    if (forceBroadcast) tickPending = true;
    return;
  }
  tickBusy = true;
  try {
    let currentState = await getState();
    const prev = lastKnownState;

    // Auto-advance: a track finished on its own and the priority queue has items
    if (queue.peek() && trackEndedNaturally(prev, currentState)) {
      if (await playQueueHead()) {
        currentState = await getState();
      }
    }

    const now = Date.now();
    const changed = forceBroadcast || hasStateChanged(prev, currentState);
    const forceSync = (now - lastBroadcastTimestamp) > FORCE_SYNC_INTERVAL_MS;

    if (changed || forceSync) {
      lastKnownState = currentState;
      lastBroadcastTimestamp = now;
      broadcast({
        type: 'STATE_UPDATE',
        data: currentState
      });
    } else {
      lastKnownState = currentState;
    }
  } catch (err) {
    console.error('Ticker error:', err);
  } finally {
    tickBusy = false;
    if (tickPending) {
      tickPending = false;
      if (hasActiveConsumers()) {
        void runTick(true);
      }
    }
  }
}

/**
 * Start the background state ticker (only called when active consumers exist).
 */
function startTicker() {
  if (tickerTimer) return;
  tickerTimer = setInterval(() => {
    if (!hasActiveConsumers()) {
      stopTicker();
      return;
    }
    void runTick(false);
  }, TICK_INTERVAL_MS);
}

/**
 * Stop the state ticker.
 */
function stopTicker() {
  if (tickerTimer) {
    clearInterval(tickerTimer);
    tickerTimer = null;
  }
}

/**
 * Reconcile ticker state with active WS clients and priority queue presence.
 * Ensures zero background polling when idle.
 */
function syncTickerState() {
  if (hasActiveConsumers()) {
    startTicker();
  } else {
    stopTicker();
  }
}

/**
 * Helper to parse JSON request bodies.
 */
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1e6) {
        req.destroy();
        reject(new Error('Body payload too large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', err => reject(err));
  });
}

/**
 * Helper to send JSON responses with CORS headers.
 */
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(data));
}

const CLIENT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

async function serveStaticFile(res, reqPath) {
  let relativePath = reqPath === '/' ? '/index.html' : reqPath;
  const safePath = path.normalize(relativePath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(CLIENT_DIR, safePath);

  if (!filePath.startsWith(CLIENT_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return true;
  }

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      return serveStaticFile(res, path.join(relativePath, 'index.html'));
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const content = await fs.readFile(filePath);

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length,
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(content);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') {
      return false;
    }
    sendJson(res, 500, { error: 'Internal Server Error' });
    return true;
  }
}

/**
 * Initialize and boot the HTTP and WebSocket servers.
 * @param {number} port
 * @returns {Promise<{ server: http.Server, wss: WebSocketServer, port: number }>}
 */
export async function startServer(port = DEFAULT_PORT) {
  if (serverInstance) {
    return { server: serverInstance, wss: wssInstance, port };
  }

  queue.loadQueue();
  queue.onQueueChange(q => {
    broadcast({ type: 'QUEUE_UPDATE', data: q });
    syncTickerState();
  });

  // Subscribe to instant macOS com.apple.Music.playerInfo notifications
  if (unsubscribePlayerInfo) unsubscribePlayerInfo();
  unsubscribePlayerInfo = onPlayerInfo(() => {
    if (hasActiveConsumers()) {
      void runTick(true);
    } else {
      // Idle: avoid polling Music.app; next client/HTTP read will fetch fresh state
      lastKnownState = null;
    }
  });

  // Pre-fetch initial state (single in-process check via native helper)
  lastKnownState = await getState();
  lastBroadcastTimestamp = Date.now();

  const server = http.createServer(async (req, res) => {
    // Handle CORS pre-flight
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400'
      });
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    // 1. Health & Server Info
    if (pathname === '/health' || pathname === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        version: APP_VERSION,
        name: 'Cadence Engine',
        timestamp: Date.now(),
        tickerActive: Boolean(tickerTimer),
        bridge: getBridgeDiagnostics()
      });
      return;
    }

    // 2. Playback State Snapshot
    if (pathname === '/api/state') {
      const state = await getState();
      lastKnownState = state;
      sendJson(res, 200, state);
      return;
    }

    // 3. Album Artwork Streaming
    if (pathname === '/api/artwork') {
      const trackId = parsedUrl.searchParams.get('id') || (lastKnownState?.track?.id);
      if (!trackId) {
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml',
          'Cache-Control': 'no-cache',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(VINYL_SVG);
        return;
      }

      const trackMeta = lastKnownState?.track?.id === trackId ? lastKnownState.track : null;
      const buf = await getArtwork(trackId, trackMeta);
      if (buf && buf.length > 0) {
        res.writeHead(200, {
          'Content-Type': 'image/jpeg',
          'Content-Length': buf.length,
          'Cache-Control': 'public, max-age=86400, immutable',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(buf);
      } else {
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml',
          'Cache-Control': 'no-cache',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(VINYL_SVG);
      }
      return;
    }

    // 3.1. Playlist's own Music.app cover (404 → client builds a 2×2 mosaic fallback)
    if (pathname === '/api/playlist-artwork') {
      const playlistId = parsedUrl.searchParams.get('id');
      const buf = await getPlaylistArtwork(playlistId);
      if (buf && buf.length > 0) {
        res.writeHead(200, {
          'Content-Type': 'image/jpeg',
          'Content-Length': buf.length,
          'Cache-Control': 'public, max-age=300',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(buf);
      } else {
        sendJson(res, 404, { error: 'No dedicated cover', id: playlistId });
      }
      return;
    }

    // 4. Playlists Catalog
    if (pathname === '/api/playlists') {
      const force = parsedUrl.searchParams.get('refresh') === 'true';
      const playlists = await getPlaylists(force);
      sendJson(res, 200, playlists);
      return;
    }

    // 4.1. Recently Added Tracks
    if (pathname === '/api/recent') {
      const force = parsedUrl.searchParams.get('refresh') === 'true';
      const limit = parseInt(parsedUrl.searchParams.get('limit') || '20', 10);
      const recent = await getRecentTracks(limit, force);
      sendJson(res, 200, recent);
      return;
    }

    // 5. Playlist Tracks Detail: /api/playlists/:id/tracks
    const playlistTracksMatch = pathname.match(/^\/api\/playlists\/([^/]+)\/tracks$/);
    if (playlistTracksMatch) {
      const playlistId = decodeURIComponent(playlistTracksMatch[1]);
      const tracks = await getPlaylistTracks(playlistId);
      sendJson(res, 200, tracks);
      return;
    }

    // 5.1. Album Tracks Detail: /api/albums/:name/tracks
    const albumTracksMatch = pathname.match(/^\/api\/albums\/([^/]+)\/tracks$/);
    if (albumTracksMatch) {
      const albumName = decodeURIComponent(albumTracksMatch[1]);
      const tracks = await getAlbumTracks(albumName);
      sendJson(res, 200, tracks);
      return;
    }

    // 5.2. Cadence Smart Queue
    if (pathname === '/api/queue' && req.method === 'GET') {
      sendJson(res, 200, queue.getQueue());
      return;
    }
    if (pathname === '/api/upcoming' && req.method === 'GET') {
      const limit = parseInt(parsedUrl.searchParams.get('limit') || '10', 10);
      sendJson(res, 200, await getUpcoming(limit));
      return;
    }

    // 5.3. Audio Output & AirPlay Device Switcher
    if (pathname === '/api/outputs' && req.method === 'GET') {
      sendJson(res, 200, await getOutputs());
      return;
    }
    if (pathname === '/api/outputs' && req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
        let outputs;
        if (body?.type === 'system') {
          outputs = await setSystemOutput(body.uid);
        } else if (body?.type === 'airplay') {
          outputs = await setAirPlayDevice(body.name, body.selected !== false);
        } else {
          sendJson(res, 400, { success: false, error: 'Invalid output type; expected "system" or "airplay"' });
          return;
        }
        sendJson(res, 200, { success: true, outputs });
      } catch (err) {
        sendJson(res, 400, { success: false, error: err.message });
      }
      return;
    }
    if (pathname === '/api/queue/next' || pathname === '/api/queue/later') {
      if (req.method !== 'POST') { sendJson(res, 405, { error: 'Method Not Allowed' }); return; }
      try {
        const body = await parseJsonBody(req);
        const item = pathname.endsWith('/next') ? queue.playNext(body.track) : queue.playLater(body.track);
        sendJson(res, 200, { success: true, item, queue: queue.getQueue() });
      } catch (err) {
        sendJson(res, 400, { success: false, error: err.message });
      }
      return;
    }
    if (pathname === '/api/queue/reorder' && req.method === 'PUT') {
      try {
        const body = await parseJsonBody(req);
        const ok = queue.reorder(body.qid, body.toIndex);
        sendJson(res, ok ? 200 : 404, { success: ok, queue: queue.getQueue() });
      } catch (err) {
        sendJson(res, 400, { success: false, error: err.message });
      }
      return;
    }
    if (pathname === '/api/queue' && req.method === 'DELETE') {
      queue.clearQueue();
      sendJson(res, 200, { success: true, queue: [] });
      return;
    }
    const queueItemMatch = pathname.match(/^\/api\/queue\/([^/]+)$/);
    if (queueItemMatch && req.method === 'DELETE') {
      const ok = queue.removeItem(decodeURIComponent(queueItemMatch[1]));
      sendJson(res, ok ? 200 : 404, { success: ok, queue: queue.getQueue() });
      return;
    }

    // 6. Action Execution (REST fallback)
    if (pathname === '/api/action' && req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
        const { action, ...payload } = body;
        if (!action) {
          sendJson(res, 400, { success: false, error: 'Missing action field' });
          return;
        }

        const result = await runAction(action, payload);
        
        // Immediately fetch and broadcast state update on action
        const newState = await getState();
        lastKnownState = newState;
        lastBroadcastTimestamp = Date.now();
        broadcast({
          type: 'STATE_UPDATE',
          data: newState
        });

        sendJson(res, 200, { ...result, state: newState });
      } catch (err) {
        sendJson(res, 400, { success: false, error: err.message });
      }
      return;
    }

    // 7. Serve Static Client Files (Mobile Web Remote)
    const served = await serveStaticFile(res, pathname);
    if (served) return;

    // 404 Fallback
    sendJson(res, 404, { error: 'Not Found', path: pathname });
  });

  // Attach WebSocket Server
  const wss = new WebSocketServer({ server });

  wss.on('connection', async (ws, req) => {
    const clientIp = req.socket.remoteAddress;
    console.log(`[Cadence WS] Client connected from ${clientIp}`);

    // Immediately push fresh state upon handshake and activate ticker while connected
    try {
      const stale = !lastKnownState || !tickerTimer || (Date.now() - (lastKnownState.timestamp || 0)) > 1000;
      const current = stale ? await getState() : lastKnownState;
      lastKnownState = current;
      lastBroadcastTimestamp = Date.now();
      ws.send(JSON.stringify({
        type: 'STATE_UPDATE',
        data: current
      }));
    } catch (err) {
      console.error('[Cadence WS] Error sending initial state:', err);
    }

    ws.send(JSON.stringify({ type: 'QUEUE_UPDATE', data: queue.getQueue() }));
    syncTickerState();

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        const { action, ...payload } = msg;

        if (action === 'getState') {
          const current = await getState();
          ws.send(JSON.stringify({
            type: 'STATE_UPDATE',
            data: current
          }));
          return;
        }

        if (action) {
          await runAction(action, payload);
          const newState = await getState();
          lastKnownState = newState;
          lastBroadcastTimestamp = Date.now();
          broadcast({
            type: 'STATE_UPDATE',
            data: newState
          });
        }
      } catch (err) {
        ws.send(JSON.stringify({
          type: 'ERROR',
          error: err.message
        }));
      }
    });

    ws.on('close', () => {
      console.log(`[Cadence WS] Client disconnected (${clientIp})`);
      syncTickerState();
    });

    ws.on('error', (err) => {
      console.error(`[Cadence WS] Client error (${clientIp}):`, err);
      syncTickerState();
    });
  });

  return new Promise((resolve, reject) => {
    server.listen(port, '0.0.0.0', () => {
      serverInstance = server;
      wssInstance = wss;
      syncTickerState();
      console.log(`🎵 Cadence Server running on http://0.0.0.0:${port}`);
      resolve({ server, wss, port });
    });

    server.on('error', err => {
      reject(err);
    });
  });
}

/**
 * Gracefully stop the server and background ticker.
 */
export async function stopServer() {
  stopTicker();
  if (unsubscribePlayerInfo) {
    unsubscribePlayerInfo();
    unsubscribePlayerInfo = null;
  }
  if (wssInstance) {
    for (const client of wssInstance.clients) {
      client.terminate();
    }
    await new Promise(r => wssInstance.close(r));
    wssInstance = null;
  }
  if (serverInstance) {
    await new Promise(r => serverInstance.close(r));
    serverInstance = null;
  }
  shutdownBridge();
  console.log('🛑 Cadence Server stopped');
}

// Auto-run if executed directly via CLI
const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isDirectRun) {
  startServer()
    .then(() => {
      // Pre-warm Swift helper & playlist cache so first mobile connect has zero cold-start lag
      setTimeout(() => {
        getState().catch(() => {});
        getPlaylists().catch(() => {});
      }, 250);
    })
    .catch(err => {
      console.error('Failed to start Cadence server:', err);
      process.exit(1);
    });

  process.on('SIGINT', async () => {
    console.log('\nReceived SIGINT. Shutting down...');
    await stopServer();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    console.log('\nReceived SIGTERM. Shutting down...');
    await stopServer();
    process.exit(0);
  });
}
