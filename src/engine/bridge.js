/**
 * 🎵 Cadence — Core Mac Engine (JXA Bridge)
 * Native macOS Music.app controller & state extractor with zero assistive-access requirements.
 */

import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

export const APP_VERSION = 'v1.1.0';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HELPER_BIN = path.join(__dirname, 'music-bridge');
const HELPER_REQUEST_TIMEOUT_MS = 15000;

// In-memory caches for low-latency delivery
const artworkCache = new Map(); // trackId -> Buffer
let playlistCache = null;
let playlistCacheTimestamp = 0;
const PLAYLIST_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minute TTL (stale-while-revalidate)
let playlistRefreshInFlight = null;

const SESSION_PLAYLIST_NAME = 'Cadence Up Next';
const SESSION_FOLDER_NAME = 'random playlist';

const escAS = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');

// Persistent native Swift helper state (eliminates osascript spawning & LaunchServices ASN overflow)
let helperProc = null;
let helperRl = null;
let helperNextId = 1;
const helperPending = new Map(); // id -> { resolve, reject, timer }
const playerInfoListeners = new Set();
let helperShuttingDown = false;
let helperRestartTimer = null;
let warnedMissingHelper = false;
let osascriptFallbackCount = 0;

function updateHelperRef() {
  if (!helperProc) return;
  const shouldKeepAlive = helperPending.size > 0 || playerInfoListeners.size > 0;
  if (shouldKeepAlive) {
    helperProc.ref?.();
    helperProc.stdout?.ref?.();
    helperProc.stderr?.ref?.();
    helperProc.stdin?.ref?.();
  } else {
    helperProc.unref?.();
    helperProc.stdout?.unref?.();
    helperProc.stderr?.unref?.();
    helperProc.stdin?.unref?.();
  }
}

function rejectAllPending(err) {
  for (const [, entry] of helperPending) {
    clearTimeout(entry.timer);
    entry.reject(err);
  }
  helperPending.clear();
}

function cleanupHelperProcess() {
  if (helperRl) {
    helperRl.close();
    helperRl = null;
  }
  if (helperProc) {
    const proc = helperProc;
    helperProc = null;
    try { proc.stdin?.end(); } catch {}
    try { proc.kill(); } catch {}
  }
}

function ensureHelper() {
  if (helperProc && !helperProc.killed && helperProc.exitCode === null) {
    return helperProc;
  }
  if (!existsSync(HELPER_BIN)) {
    if (!warnedMissingHelper) {
      warnedMissingHelper = true;
      console.warn('[Cadence Bridge] Native helper missing at', HELPER_BIN, '— run "npm run build:bridge". Falling back to osascript.');
    }
    return null;
  }

  helperShuttingDown = false;
  const child = spawn(HELPER_BIN, [], {
    stdio: ['pipe', 'pipe', 'pipe']
  });
  helperProc = child;

  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  helperRl = rl;

  rl.on('line', (line) => {
    if (!line) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }

    if (msg.event === 'playerInfo') {
      for (const listener of playerInfoListeners) {
        try {
          listener(msg.data || {});
        } catch (err) {
          console.error('[Cadence Bridge] playerInfo listener error:', err);
        }
      }
      return;
    }

    if (msg.event === 'ready') {
      return;
    }

    if (msg.id !== undefined && helperPending.has(msg.id)) {
      const entry = helperPending.get(msg.id);
      helperPending.delete(msg.id);
      clearTimeout(entry.timer);
      updateHelperRef();
      if (msg.ok) {
        entry.resolve(msg.data);
      } else {
        entry.reject(new Error(msg.error || 'Native bridge error'));
      }
    }
  });

  child.stderr.on('data', (chunk) => {
    const text = chunk.toString().trim();
    if (text) console.error('[Cadence Bridge Helper stderr]', text);
  });

  child.on('exit', (code, signal) => {
    if (helperProc === child) {
      helperProc = null;
    }
    if (helperRl === rl) {
      rl.close();
      helperRl = null;
    }
    rejectAllPending(new Error(`Native bridge exited (code=${code}, signal=${signal})`));

    if (!helperShuttingDown && playerInfoListeners.size > 0 && !helperRestartTimer) {
      helperRestartTimer = setTimeout(() => {
        helperRestartTimer = null;
        if (!helperShuttingDown && playerInfoListeners.size > 0) {
          ensureHelper();
        }
      }, 1000);
      helperRestartTimer.unref?.();
    }
  });

  child.on('error', (err) => {
    console.error('[Cadence Bridge] Helper process error:', err);
    if (helperProc === child) {
      helperProc = null;
    }
    rejectAllPending(err);
  });

  updateHelperRef();
  return child;
}

process.once('exit', () => {
  helperShuttingDown = true;
  cleanupHelperProcess();
});

function callHelper(cmd, extra = {}) {
  const proc = ensureHelper();
  if (!proc) return null;

  return new Promise((resolve, reject) => {
    const id = helperNextId++;
    const timer = setTimeout(() => {
      if (helperPending.has(id)) {
        helperPending.delete(id);
        updateHelperRef();
        reject(new Error(`Native bridge timeout on "${cmd}"`));
      }
    }, HELPER_REQUEST_TIMEOUT_MS);

    helperPending.set(id, { resolve, reject, timer });
    updateHelperRef();

    try {
      proc.stdin.write(JSON.stringify({ id, cmd, ...extra }) + '\n');
    } catch (err) {
      clearTimeout(timer);
      helperPending.delete(id);
      updateHelperRef();
      reject(err);
    }
  });
}

/**
 * Subscribe to instant macOS DistributedNotificationCenter `com.apple.Music.playerInfo` events.
 * Returns an unsubscribe function.
 * @param {(info: Record<string, any>) => void} listener
 * @returns {() => void}
 */
export function onPlayerInfo(listener) {
  playerInfoListeners.add(listener);
  ensureHelper();
  updateHelperRef();
  return () => {
    playerInfoListeners.delete(listener);
    updateHelperRef();
  };
}

/**
 * Cleanly terminate the persistent native helper (used during server shutdown).
 */
export function shutdownBridge() {
  helperShuttingDown = true;
  if (helperRestartTimer) {
    clearTimeout(helperRestartTimer);
    helperRestartTimer = null;
  }
  playerInfoListeners.clear();
  rejectAllPending(new Error('Bridge shutting down'));
  cleanupHelperProcess();
}

/**
 * Return lightweight diagnostics about the native bridge helper.
 */
export function getBridgeDiagnostics() {
  return {
    nativeHelperAvailable: existsSync(HELPER_BIN),
    nativeHelperPid: helperProc?.pid ?? null,
    osascriptFallbackCount
  };
}

function runOsascriptFallback(args, script) {
  osascriptFallbackCount++;
  return new Promise((resolve, reject) => {
    const child = spawn('osascript', args, {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', chunk => {
      stdout += chunk;
    });

    child.stderr.on('data', chunk => {
      stderr += chunk;
    });

    child.on('close', code => {
      if (code !== 0) {
        reject(new Error(`osascript Error (code ${code}): ${stderr.trim()}`));
      } else {
        resolve(stdout.trim());
      }
    });

    child.on('error', err => reject(err));

    child.stdin.write(script);
    child.stdin.end();
  });
}

/**
 * Execute a JXA script string in-process via the persistent native helper
 * (falls back to osascript only if the helper binary is unavailable).
 * @param {string} script
 * @returns {Promise<string>}
 */
export function runJXA(script) {
  const viaHelper = callHelper('runJXA', { script });
  if (viaHelper) return viaHelper;
  return runOsascriptFallback(['-l', 'JavaScript'], script);
}

/**
 * Execute an AppleScript string in-process via the persistent native helper
 * (falls back to osascript only if the helper binary is unavailable).
 * @param {string} script
 * @returns {Promise<string>}
 */
function runAppleScript(script) {
  const viaHelper = callHelper('runAppleScript', { script });
  if (viaHelper) return viaHelper;
  return runOsascriptFallback([], script);
}

/**
 * Super-fast check (sub-1ms) to determine if Music.app is active.
 * Uses Darwin libproc inside the persistent helper — zero pgrep/LaunchServices overhead.
 * @returns {Promise<boolean>}
 */
export async function isMusicRunning() {
  const viaHelper = callHelper('isMusicRunning');
  if (viaHelper) {
    try {
      return Boolean(await viaHelper);
    } catch {
      // Fall through to pgrep if helper errored mid-request
    }
  }
  try {
    await execFileAsync('pgrep', ['-x', 'Music']);
    return true;
  } catch {
    return false;
  }
}

/**
 * Launch macOS Music.app if inactive.
 * @returns {Promise<boolean>}
 */
export async function launchMusic() {
  try {
    await execFileAsync('open', ['-a', 'Music']);
    return true;
  } catch (err) {
    console.error('Failed to launch Music.app:', err);
    return false;
  }
}

/**
 * Retrieve comprehensive real-time playback state from Music.app.
 * Sub-25ms execution when Music is running.
 */
export async function getState() {
  const viaHelper = callHelper('getState');
  if (viaHelper) {
    try {
      const state = await viaHelper;
      state.timestamp = Date.now();
      return state;
    } catch (err) {
      console.error('[Cadence Bridge] Native getState failed, falling back:', err.message);
    }
  }

  const running = await isMusicRunning();
  const now = Date.now();

  if (!running) {
    return {
      isRunning: false,
      playerState: 'stopped',
      track: null,
      position: 0,
      volume: 0,
      shuffle: false,
      repeat: 'off',
      currentPlaylist: null,
      timestamp: now
    };
  }

  const script = `
(() => {
  const music = Application("Music");
  const state = music.playerState();
  let trackInfo = null;
  let currentPlaylistName = null;
  
  if (state !== "stopped") {
    try {
      const cur = music.currentTrack;
      const artworks = cur.artworks();
      trackInfo = {
        id: cur.persistentID(),
        name: cur.name(),
        artist: cur.artist(),
        album: cur.album(),
        duration: cur.duration(),
        artworkAvailable: artworks.length > 0
      };
    } catch(e) {}
    try {
      const curPlaylist = music.currentPlaylist;
      currentPlaylistName = curPlaylist.name();
    } catch(e) {}
  }
  
  return JSON.stringify({
    isRunning: true,
    playerState: state,
    position: state !== "stopped" ? music.playerPosition() : 0,
    volume: music.soundVolume(),
    shuffle: music.shuffleEnabled(),
    repeat: music.songRepeat(),
    currentPlaylist: currentPlaylistName,
    track: trackInfo
  });
})()
`;

  try {
    const raw = await runJXA(script);
    const parsed = JSON.parse(raw);
    parsed.timestamp = now;
    return parsed;
  } catch (err) {
    return {
      isRunning: true,
      playerState: 'stopped',
      track: null,
      position: 0,
      volume: 0,
      shuffle: false,
      repeat: 'off',
      currentPlaylist: null,
      timestamp: now,
      error: err.message
    };
  }
}

/**
 * Wrap a targetPl track-fill snippet with hidden session playlist setup,
 * native playback launch, and shuffle preservation.
 */
function buildSessionPlaylistScript(fillBody, shuffle) {
  const shuffleBlock = typeof shuffle === 'boolean'
    ? `
  set shuffle enabled to ${shuffle}
  play targetPl`
    : `
  -- Tapping a specific song starts at index 0 cleanly, then restores prior shuffle mode
  set wasShuffle to shuffle enabled
  set shuffle enabled to false
  play targetPl
  if wasShuffle is true then set shuffle enabled to true`;

  return `
tell application "Music"
  set folderPl to missing value
  try
    set folderPl to (first folder playlist whose name is "${escAS(SESSION_FOLDER_NAME)}")
  end try
  set targetPl to missing value
  try
    set targetPl to (first user playlist whose name is "${escAS(SESSION_PLAYLIST_NAME)}")
  end try
  if targetPl is missing value then
    set targetPl to make new user playlist with properties {name:"${escAS(SESSION_PLAYLIST_NAME)}"}
  end if
  if folderPl is not missing value then
    try
      if (name of parent of targetPl) is not "${escAS(SESSION_FOLDER_NAME)}" then move targetPl to folderPl
    on error
      try
        move targetPl to folderPl
      end try
    end try
  end if
  delete every track of targetPl
${fillBody}${shuffleBlock}
  return count of tracks of targetPl
end tell
`;
}

/**
 * Build/refresh the hidden reusable playlist inside Music.app and play an album
 * natively so Next/Prev/Shuffle/Repeat and macOS Up Next work without daemon hijacking.
 */
async function playAlbumInSessionPlaylist(albumName, { trackId, shuffle } = {}) {
  const album = String(albumName || '').trim();
  if (!album) return { success: false, error: 'Missing album' };

  const tracks = await getAlbumTracks(album);
  if (!tracks || tracks.length === 0) return { success: false, error: 'Album not found' };

  const idx = trackId ? tracks.findIndex(t => t.id === trackId) : 0;
  const startIdx = idx >= 0 ? idx : 0;
  const orderedIds = [...tracks.slice(startIdx), ...tracks.slice(0, startIdx)].map(t => t.id);
  const idListLiteral = orderedIds.map(id => `"${escAS(id)}"`).join(', ');

  const fillBody = `  repeat with pid in {${idListLiteral}}
    try
      duplicate (first track of library playlist 1 whose persistent ID is (pid as text)) to targetPl
    end try
  end repeat`;

  const countStr = await runAppleScript(buildSessionPlaylistScript(fillBody, shuffle));
  return { success: Number(countStr) > 0 };
}

/**
 * Play a playlist starting at a tapped track by bulk-duplicating rotated contiguous
 * slices ([k..N] + [1..k-1]) into the hidden session playlist (~0.2-0.5s even on 350+ songs).
 */
async function playPlaylistTrackInSessionPlaylist(playlistId, trackId) {
  const pid = String(playlistId || '').trim();
  const tid = String(trackId || '').trim();
  if (!pid || !tid) return { success: false, error: 'Missing playlistId or trackId' };

  const fillBody = `  set srcPl to (first playlist whose persistent ID is "${escAS(pid)}")
  set n to count of tracks of srcPl
  if n is 0 then return 0
  set pids to persistent ID of every track of srcPl
  set k to 1
  repeat with i from 1 to n
    if (item i of pids as text) is "${escAS(tid)}" then
      set k to i
      exit repeat
    end if
  end repeat
  if k is 1 then
    if n is 1 then
      duplicate track 1 of srcPl to targetPl
    else
      duplicate (tracks 1 thru n of srcPl) to targetPl
    end if
  else
    if k is n then
      duplicate track n of srcPl to targetPl
    else
      duplicate (tracks k thru n of srcPl) to targetPl
    end if
    if k is 2 then
      duplicate track 1 of srcPl to targetPl
    else
      duplicate (tracks 1 thru (k - 1) of srcPl) to targetPl
    end if
  end if`;

  const countStr = await runAppleScript(buildSessionPlaylistScript(fillBody));
  return { success: Number(countStr) > 0 };
}

/**
 * Execute a playback action or transport command on Music.app.
 * @param {string} action 
 * @param {object} payload 
 */
export async function executeAction(action, payload = {}) {
  const running = await isMusicRunning();

  if (!running) {
    if (action === 'launchMusic') {
      const launched = await launchMusic();
      return { success: launched };
    }
    return { success: false, error: 'Music.app is not running' };
  }

  switch (action) {
    case 'playpause':
    case 'playPause': {
      await runJXA('Application("Music").playpause();');
      return { success: true };
    }
    case 'play': {
      await runJXA('Application("Music").play();');
      return { success: true };
    }
    case 'pause': {
      await runJXA('Application("Music").pause();');
      return { success: true };
    }
    case 'next': {
      await runJXA('Application("Music").nextTrack();');
      return { success: true };
    }
    case 'previous': {
      // 2-Phase Rewind Logic: If > 3s, rewind to start; if <= 3s, previous track
      const script = `
(() => {
  const music = Application("Music");
  if (!${Boolean(payload.force)} && music.playerState() !== "stopped" && music.playerPosition() > 3) {
    music.playerPosition = 0;
  } else {
    music.previousTrack();
  }
})()
`;
      await runJXA(script);
      return { success: true };
    }
    case 'seek': {
      const pos = Math.max(0, Number(payload.position) || 0);
      await runJXA(`Application("Music").playerPosition = ${pos};`);
      return { success: true, position: pos };
    }
    case 'setVolume': {
      const vol = Math.max(0, Math.min(100, Math.round(Number(payload.volume) || 0)));
      await runJXA(`Application("Music").soundVolume = ${vol};`);
      return { success: true, volume: vol };
    }
    case 'setShuffle': {
      const shuffle = Boolean(payload.shuffle);
      await runJXA(`Application("Music").shuffleEnabled = ${shuffle};`);
      return { success: true, shuffle };
    }
    case 'setRepeat': {
      // Apple Music accepts: 'off', 'one', 'all'
      const mode = ['off', 'one', 'all'].includes(payload.repeat) ? payload.repeat : 'off';
      await runJXA(`Application("Music").songRepeat = "${mode}";`);
      return { success: true, repeat: mode };
    }
    case 'playPlaylist': {
      const id = String(payload.playlistId || '').trim();
      if (!id) return { success: false, error: 'Missing playlistId' };
      const script = `
(() => {
  const music = Application("Music");
  const targetId = "${id.replace(/"/g, '\\"')}";
  const list = music.playlists.whose({ persistentID: targetId })();
  if (list && list.length > 0) {
    list[0].play();
    return true;
  }
  const byName = music.playlists.byName(targetId);
  if (byName) {
    byName.play();
    return true;
  }
  return false;
})()
`;
      const res = await runJXA(script);
      return { success: res === 'true' };
    }
    case 'playAlbum': {
      return playAlbumInSessionPlaylist(payload.album, {
        trackId: payload.trackId,
        shuffle: typeof payload.shuffle === 'boolean' ? payload.shuffle : undefined
      });
    }
    case 'stop': {
      await runJXA('Application(\"Music\").stop();');
      return { success: true };
    }
    case 'playTrack': {
      const id = String(payload.trackId || '').trim();
      if (!id) return { success: false, error: 'Missing trackId' };
      if (payload.playlistId) {
        return playPlaylistTrackInSessionPlaylist(payload.playlistId, id);
      }
      const script = `
(() => {
  const music = Application("Music");
  const targetId = "${id.replace(/"/g, '\\"')}";
  const list = music.tracks.whose({ persistentID: targetId })();
  if (list && list.length > 0) {
    list[0].play();
    return true;
  }
  return false;
})()
`;
      const res = await runJXA(script);
      return { success: res === 'true' };
    }
    default:
      return { success: false, error: `Unknown action: ${action}` };
  }
}

/**
 * Fetch 600x600 album artwork from the public iTunes Search API as a fallback
 * for streamed/uncached Apple Music tracks.
 * @param {{ name?: string, artist?: string, album?: string }|null} meta
 * @returns {Promise<Buffer|null>}
 */
async function fetchItunesArtwork(meta) {
  if (!meta) return null;
  const termParts = [meta.artist, meta.name || meta.album].filter(Boolean);
  if (termParts.length === 0) return null;

  try {
    const query = termParts.join(' ');
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=5`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;

    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    const targetAlbum = (meta.album || '').trim().toLowerCase();
    const targetName = (meta.name || '').trim().toLowerCase();

    const best =
      results.find(r => r.artworkUrl100 && targetAlbum && (r.collectionName || '').toLowerCase() === targetAlbum) ||
      results.find(r => r.artworkUrl100 && targetName && (r.trackName || '').toLowerCase() === targetName) ||
      results.find(r => r.artworkUrl100);

    if (!best?.artworkUrl100) return null;
    const hiResUrl = best.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.');
    const imgRes = await fetch(hiResUrl, { signal: AbortSignal.timeout(4000) });
    if (!imgRes.ok) return null;

    const buf = Buffer.from(await imgRes.arrayBuffer());
    return buf.length > 0 ? buf : null;
  } catch {
    return null;
  }
}

/**
 * Retrieve high-resolution artwork buffer for a given track persistent ID.
 * Checks `current track` first (covering streamed/Autoplay tracks not in Library),
 * then Library tracks, and falls back to iTunes Search API when Music.app has no cached art.
 * @param {string} trackId
 * @param {{ name?: string, artist?: string, album?: string }|null} [trackMeta]
 * @returns {Promise<Buffer|null>}
 */
export async function getArtwork(trackId, trackMeta = null) {
  if (!trackId) return null;

  if (artworkCache.has(trackId)) {
    return artworkCache.get(trackId);
  }

  const running = await isMusicRunning();
  if (!running) return null;

  const escapedId = trackId.replace(/"/g, '\\"');
  const tempFile = path.join('/tmp', `cadence_art_${trackId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`);

  const appleScript = `
tell application "Music"
  set targetTrack to missing value
  if player state is not stopped then
    try
      set ct to current track
      if (persistent ID of ct) is "${escapedId}" then set targetTrack to ct
    end try
  end if
  if targetTrack is missing value then
    set matchedTracks to (every track whose persistent ID is "${escapedId}")
    if (count of matchedTracks) > 0 then set targetTrack to item 1 of matchedTracks
  end if
  if targetTrack is not missing value then
    try
      if (count of artworks of targetTrack) > 0 then
        set rawArt to raw data of artwork 1 of targetTrack
        set targetFile to (open for access (POSIX file "${tempFile}") with write permission)
        try
          set eof targetFile to 0
          write rawArt to targetFile
          close access targetFile
          return "SUCCESS"
        on error
          try
            close access targetFile
          end try
        end try
      end if
    end try
    set tName to ""
    set tArtist to ""
    set tAlbum to ""
    try
      set tName to name of targetTrack
    end try
    try
      set tArtist to artist of targetTrack
    end try
    try
      set tAlbum to album of targetTrack
    end try
    return "NO_ART\t" & tName & "\t" & tArtist & "\t" & tAlbum
  end if
  return "NO_ART"
end tell
`;

  let resolvedMeta = trackMeta;

  try {
    const stdout = await runAppleScript(appleScript);
    const trimmed = stdout.trim();
    if (trimmed === 'SUCCESS') {
      const buf = await fs.readFile(tempFile);
      if (buf.length > 0) {
        artworkCache.set(trackId, buf);
        return buf;
      }
    }

    if (trimmed.startsWith('NO_ART\t')) {
      const [, name = '', artist = '', album = ''] = trimmed.split('\t');
      if (!resolvedMeta && (name || artist || album)) {
        resolvedMeta = { name, artist, album };
      } else if (resolvedMeta) {
        resolvedMeta = {
          name: resolvedMeta.name || name,
          artist: resolvedMeta.artist || artist,
          album: resolvedMeta.album || album
        };
      }
    }
  } catch (err) {
    console.error(`Artwork extraction failed for track ${trackId}:`, err);
  } finally {
    await fs.unlink(tempFile).catch(() => {});
  }

  const itunesBuf = await fetchItunesArtwork(resolvedMeta);
  if (itunesBuf && itunesBuf.length > 0) {
    artworkCache.set(trackId, itunesBuf);
    return itunesBuf;
  }

  return null;
}

const PLAYLIST_ART_TTL_MS = 5 * 60 * 1000;
const playlistArtworkCache = new Map(); // playlistId -> { buf: Buffer|null, ts: number }

/**
 * Retrieve the dedicated cover image Music.app holds for a playlist (custom or curated cover).
 * Returns null when the playlist has no cover of its own so the client can build a mosaic instead.
 * Results (including misses) are cached briefly so edited covers still show up.
 * @param {string} playlistId
 * @returns {Promise<Buffer|null>}
 */
export async function getPlaylistArtwork(playlistId) {
  if (!playlistId) return null;

  const hit = playlistArtworkCache.get(playlistId);
  if (hit && Date.now() - hit.ts < PLAYLIST_ART_TTL_MS) return hit.buf;

  const running = await isMusicRunning();
  if (!running) return null;

  const safeId = String(playlistId).replace(/[^A-Za-z0-9]/g, '');
  const tempFile = path.join('/tmp', `cadence_plart_${safeId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`);

  const appleScript = `
tell application "Music"
  try
    set targetPlaylist to first user playlist whose persistent ID is "${safeId}"
  on error
    return "NO_ART"
  end try
  if (count of artworks of targetPlaylist) > 0 then
    set rawArt to raw data of artwork 1 of targetPlaylist
    set targetFile to (open for access (POSIX file "${tempFile}") with write permission)
    set eof targetFile to 0
    write rawArt to targetFile
    close access targetFile
    return "SUCCESS"
  end if
  return "NO_ART"
end tell
`;

  try {
    const stdout = await runAppleScript(appleScript);
    let buf = null;
    if (stdout.trim() === 'SUCCESS') {
      buf = await fs.readFile(tempFile);
      if (buf.length === 0) buf = null;
    }
    playlistArtworkCache.set(playlistId, { buf, ts: Date.now() });
    return buf;
  } catch (err) {
    console.error(`Playlist artwork extraction failed for ${playlistId}:`, err);
    return null;
  } finally {
    await fs.unlink(tempFile).catch(() => {});
  }
}

/**
 * Fetch all user playlists with 5-minute stale-while-revalidate caching and request deduplication.
 * @param {boolean} forceRefresh
 * @returns {Promise<Array<{ id: string, name: string }>>}
 */
export async function getPlaylists(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && playlistCache) {
    if (now - playlistCacheTimestamp < PLAYLIST_CACHE_TTL_MS) {
      return playlistCache;
    }
    if (!playlistRefreshInFlight) {
      refreshPlaylistsFromMusic().catch(() => {});
    }
    return playlistCache;
  }

  if (!forceRefresh && playlistRefreshInFlight) {
    return playlistRefreshInFlight;
  }

  return refreshPlaylistsFromMusic();
}

async function refreshPlaylistsFromMusic() {
  if (playlistRefreshInFlight) {
    return playlistRefreshInFlight;
  }

  playlistRefreshInFlight = (async () => {
    const running = await isMusicRunning();
    if (!running) return playlistCache || [];

    const script = `
(() => {
  const music = Application("Music");
  const pls = music.userPlaylists();
  const res = [];
  for (let i = 0; i < pls.length; i++) {
    const p = pls[i];
    const name = p.name();
    if (name === "Music" || name === "Music Videos" || name === "${escAS(SESSION_PLAYLIST_NAME)}") continue;
    let folder = null;
    try { folder = p.parent().name(); } catch(e) {}
    let firstTrackId = null;
    let count = 0;
    try {
      count = p.tracks.length;
      if (count > 0) {
        firstTrackId = p.tracks[0].persistentID();
      }
    } catch(e) {}
    res.push({
      id: p.persistentID(),
      name: name,
      tracksCount: count,
      folder: folder,
      firstTrackId: firstTrackId
    });
  }
  return JSON.stringify(res);
})()
`;

    try {
      const raw = await runJXA(script);
      playlistCache = JSON.parse(raw);
      playlistCacheTimestamp = Date.now();
      return playlistCache;
    } catch (err) {
      console.error('Failed to get playlists:', err);
      return playlistCache || [];
    } finally {
      playlistRefreshInFlight = null;
    }
  })();

  return playlistRefreshInFlight;
}

/**
 * Fetch tracks within a specific playlist.
 * @param {string} playlistId 
 * @returns {Promise<Array<{ id: string, name: string, artist: string, duration: number }>>}
 */
export async function getPlaylistTracks(playlistId) {
  if (!playlistId) return [];
  const running = await isMusicRunning();
  if (!running) return [];

  const script = `
(() => {
  const music = Application("Music");
  const targetId = "${playlistId.replace(/"/g, '\\"')}";
  const pl = music.playlists.whose({ persistentID: targetId })()[0];
  if (!pl) return "[]";
  // Batched property fetch: one Apple Event per property instead of one per track (52s → <100ms on 781 tracks)
  const T = pl.tracks;
  const ids = T.persistentID(), names = T.name(), artists = T.artist(), albums = T.album(), durations = T.duration();
  return JSON.stringify(ids.map((id, i) => ({
    id: id,
    name: names[i],
    artist: artists[i],
    album: albums[i],
    duration: durations[i]
  })));
})()
`;

  try {
    const raw = await runJXA(script);
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Failed to get tracks for playlist ${playlistId}:`, err);
    return [];
  }
}

/**
 * Fetch all tracks belonging to a specific album.
 * @param {string} albumName
 * @returns {Promise<Array<{ id: string, name: string, artist: string, duration: number }>>}
 */
export async function getAlbumTracks(albumName) {
  if (!albumName) return [];
  const running = await isMusicRunning();
  if (!running) return [];

  const script = `
(() => {
  const music = Application("Music");
  const target = "${albumName.replace(/"/g, '\\"')}";
  const T = music.tracks.whose({ album: target });
  const ids = T.persistentID(), names = T.name(), artists = T.artist(), durations = T.duration();
  const trackNums = T.trackNumber(), discNums = T.discNumber();
  return JSON.stringify(ids.map((id, i) => ({
    id: id,
    name: names[i],
    artist: artists[i],
    album: target,
    duration: durations[i],
    trackNumber: trackNums[i],
    discNumber: discNums[i]
  })));
})()
`;

  try {
    const raw = await runJXA(script);
    // Natural album order: disc, then track number
    return JSON.parse(raw).sort((x, y) => (x.discNumber || 1) - (y.discNumber || 1) || (x.trackNumber || 0) - (y.trackNumber || 0));
  } catch (err) {
    console.error(`Failed to get tracks for album ${albumName}:`, err);
    return [];
  }
}

let recentTracksCache = null;
let recentTracksCacheTimestamp = 0;
const RECENT_TRACKS_CACHE_TTL_MS = 60000;

/**
 * Fetch recently added tracks from user's library.
 * @param {number} limit
 * @param {boolean} forceRefresh
 * @returns {Promise<Array<{ id: string, name: string, artist: string, duration: number }>>}
 */
export async function getRecentTracks(limit = 20, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && recentTracksCache && (now - recentTracksCacheTimestamp < RECENT_TRACKS_CACHE_TTL_MS)) {
    return recentTracksCache;
  }

  const running = await isMusicRunning();
  if (!running) return [];

  const script = `
tell application "Music"
  set d to (current date) - (60 * days)
  set recentList to (every track of library playlist 1 whose date added > d)
  set out to {}
  set c to 0
  repeat with t in recentList
    try
      set end of out to ("{\\"id\\":\\"" & (persistent ID of t) & "\\",\\"name\\":\\"" & (my escapeJson(name of t)) & "\\",\\"artist\\":\\"" & (my escapeJson(artist of t)) & "\\",\\"album\\":\\"" & (my escapeJson(album of t)) & "\\",\\"duration\\":" & (duration of t) & "}")
      set c to c + 1
      if c ≥ ${Math.max(limit, 60)} then exit repeat
    end try
  end repeat
  set AppleScript's text item delimiters to ","
  return "[" & (out as text) & "]"
end tell

on escapeJson(txt)
  set AppleScript's text item delimiters to "\\\\"
  set bits to text items of txt
  set AppleScript's text item delimiters to "\\\\\\\\"
  set txt to bits as text
  set AppleScript's text item delimiters to "\\""
  set bits to text items of txt
  set AppleScript's text item delimiters to "\\\\\\""
  return bits as text
end escapeJson
`;

  try {
    const stdout = await runAppleScript(script);
    recentTracksCache = JSON.parse(stdout.trim() || '[]');
    recentTracksCacheTimestamp = now;
    return recentTracksCache;
  } catch (err) {
    console.error('Failed to get recent tracks:', err);
    return recentTracksCache || [];
  }
}

/**
 * Preview the next tracks of the active playlist/album after the current track.
 * Returns [] when shuffle is on (order is unknowable) or nothing is playing.
 * @param {number} limit
 */
export async function getUpcoming(limit = 10) {
  const running = await isMusicRunning();
  if (!running) return [];
  const n = Math.max(1, Math.min(50, Number(limit) | 0 || 10));

  const script = `
(() => {
  const music = Application("Music");
  if (music.playerState() === "stopped" || music.shuffleEnabled()) return "[]";
  const curId = music.currentTrack.persistentID();
  const ids = music.currentPlaylist.tracks.persistentID();
  const idx = ids.indexOf(curId);
  if (idx === -1) return "[]";
  const out = [];
  for (let i = idx + 1; i < ids.length && out.length < ${n}; i++) {
    const t = music.currentPlaylist.tracks[i];
    out.push({ id: ids[i], name: t.name(), artist: t.artist(), album: t.album(), duration: t.duration() });
  }
  return JSON.stringify(out);
})()
`;
  try {
    return JSON.parse(await runJXA(script));
  } catch (err) {
    console.error('Failed to get upcoming tracks:', err.message);
    return [];
  }
}

/**
 * Enumerate Mac CoreAudio output devices and Music.app AirPlay devices.
 * @returns {Promise<{ activeOutputName: string, system: Array, airplay: Array }>}
 */
export async function getOutputs() {
  let system = [];
  try {
    const res = await callHelper('getAudioOutputs');
    if (Array.isArray(res)) system = res;
  } catch (err) {
    console.error('Failed to get CoreAudio outputs:', err.message);
  }

  let airplay = [];
  if (await isMusicRunning()) {
    const script = `
(() => {
  const music = Application("Music");
  const devs = music.airplayDevices();
  const out = [];
  for (let i = 0; i < devs.length; i++) {
    const d = devs[i];
    let net = null;
    try { net = d.networkAddress() || null; } catch(e) {}
    let available = true;
    try { available = Boolean(d.available()); } catch(e) {}
    out.push({
      name: d.name(),
      kind: String(d.kind()),
      selected: Boolean(d.selected()),
      active: Boolean(d.active()),
      available,
      networkAddress: net
    });
  }
  return JSON.stringify(out);
})()
`;
    try {
      const parsed = JSON.parse(await runJXA(script));
      if (Array.isArray(parsed)) {
        airplay = parsed.filter(d => d.available !== false);
      }
    } catch (err) {
      console.error('Failed to get AirPlay devices:', err.message);
    }
  }

  const selectedExternalAirPlay = airplay.filter(d => d.selected && d.kind !== 'computer');
  const selectedSystem = system.find(d => d.selected);
  const activeOutputName = selectedExternalAirPlay.length > 0
    ? selectedExternalAirPlay.map(d => d.name).join(' + ')
    : (selectedSystem?.name || 'Mac Speakers');

  return { activeOutputName, system, airplay };
}

/**
 * Select or deselect an AirPlay target inside Music.app.
 * Ensures the local "computer" target stays selected if turning off the last external device.
 * @param {string} name
 * @param {boolean} [selected=true]
 */
export async function setAirPlayDevice(name, selected = true) {
  if (!name || typeof name !== 'string') {
    throw new Error('Missing AirPlay device name');
  }
  const running = await isMusicRunning();
  if (!running) {
    throw new Error('Music.app is not running');
  }

  const escaped = name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const targetFlag = selected ? 'true' : 'false';
  const appleScript = `
tell application "Music"
  set matchedDevs to (every AirPlay device whose name is "${escaped}")
  if (count of matchedDevs) is 0 then error "AirPlay device not found: ${escaped}"
  set targetDev to item 1 of matchedDevs
  if ${targetFlag} is false then
    set selectedCount to count of (every AirPlay device whose selected is true)
    if selectedCount <= 1 then
      set compDevs to (every AirPlay device whose kind is computer)
      if (count of compDevs) > 0 then
        set selected of item 1 of compDevs to true
      end if
    end if
  end if
  set selected of targetDev to ${targetFlag}
  return "OK"
end tell
`;
  await runAppleScript(appleScript);
  return getOutputs();
}

/**
 * Switch the Mac's default CoreAudio output device by UID and ensure Music.app
 * routes to "computer" if no local playback target was selected.
 * @param {string} uid
 */
export async function setSystemOutput(uid) {
  if (!uid || typeof uid !== 'string') {
    throw new Error('Missing system audio device uid');
  }
  const result = await callHelper('setAudioOutput', { uid });
  if (!result) {
    throw new Error('Native Swift audio bridge is unavailable');
  }

  if (await isMusicRunning()) {
    const ensureComputerScript = `
tell application "Music"
  set compDevs to (every AirPlay device whose kind is computer)
  if (count of compDevs) > 0 then
    set compDev to item 1 of compDevs
    if selected of compDev is false then
      set selected of compDev to true
    end if
  end if
end tell
`;
    await runAppleScript(ensureComputerScript).catch(() => {});
  }

  return getOutputs();
}
