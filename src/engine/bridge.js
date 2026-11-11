/**
 * 🎵 Cadence — Core Mac Engine (JXA Bridge)
 * Native macOS Music.app controller & state extractor with zero assistive-access requirements.
 */

import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export const APP_VERSION = 'v0.1.0';

const execFileAsync = promisify(execFile);

// In-memory caches for low-latency delivery
const artworkCache = new Map(); // trackId -> Buffer
let playlistCache = null;
let playlistCacheTimestamp = 0;
const PLAYLIST_CACHE_TTL_MS = 60 * 1000; // 1 minute TTL

/**
 * Execute a JXA script string via stdin to avoid shell escaping issues.
 * @param {string} script 
 * @returns {Promise<string>}
 */
export function runJXA(script) {
  return new Promise((resolve, reject) => {
    const child = spawn('osascript', ['-l', 'JavaScript'], {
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
        reject(new Error(`JXA Error (code ${code}): ${stderr.trim()}`));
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
 * Super-fast check (sub-3ms) to determine if Music.app is active.
 * Prevents unintended app launches from Apple Events.
 * @returns {Promise<boolean>}
 */
export async function isMusicRunning() {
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
      const album = String(payload.album || '').trim();
      if (!album) return { success: false, error: 'Missing album' };
      const script = `
(() => {
  const music = Application("Music");
  const target = "${album.replace(/"/g, '\\"')}";
  const list = music.tracks.whose({ album: target })();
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
    case 'stop': {
      await runJXA('Application(\"Music\").stop();');
      return { success: true };
    }
    case 'playTrack': {
      const id = String(payload.trackId || '').trim();
      if (!id) return { success: false, error: 'Missing trackId' };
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
 * Retrieve high-resolution artwork buffer for a given track persistent ID.
 * Returns in-memory cached Buffer on hit; extracts raw JPEG via AppleScript on miss.
 * @param {string} trackId 
 * @returns {Promise<Buffer|null>}
 */
export async function getArtwork(trackId) {
  if (!trackId) return null;

  if (artworkCache.has(trackId)) {
    return artworkCache.get(trackId);
  }

  const running = await isMusicRunning();
  if (!running) return null;

  const tempFile = path.join('/tmp', `cadence_art_${trackId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`);

  const appleScript = `
tell application "Music"
  set matchedTracks to (every track whose persistent ID is "${trackId.replace(/"/g, '\\"')}")
  if (count of matchedTracks) > 0 then
    set targetTrack to item 1 of matchedTracks
    if (count of artworks of targetTrack) > 0 then
      set rawArt to raw data of artwork 1 of targetTrack
      set targetFile to (open for access (POSIX file "${tempFile}") with write permission)
      set eof targetFile to 0
      write rawArt to targetFile
      close access targetFile
      return "SUCCESS"
    end if
  end if
  return "NO_ART"
end tell
`;

  try {
    const { stdout } = await execFileAsync('osascript', ['-e', appleScript]);
    if (stdout.trim() === 'SUCCESS') {
      const buf = await fs.readFile(tempFile);
      artworkCache.set(trackId, buf);
      return buf;
    }
    return null;
  } catch (err) {
    console.error(`Artwork extraction failed for track ${trackId}:`, err);
    return null;
  } finally {
    await fs.unlink(tempFile).catch(() => {});
  }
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
    const { stdout } = await execFileAsync('osascript', ['-e', appleScript]);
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
 * Fetch all user playlists with in-memory caching.
 * @param {boolean} forceRefresh 
 * @returns {Promise<Array<{ id: string, name: string }>>}
 */
export async function getPlaylists(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && playlistCache && (now - playlistCacheTimestamp < PLAYLIST_CACHE_TTL_MS)) {
    return playlistCache;
  }

  const running = await isMusicRunning();
  if (!running) return [];

  const script = `
(() => {
  const music = Application("Music");
  const pls = music.userPlaylists();
  const res = [];
  for (let i = 0; i < pls.length; i++) {
    const p = pls[i];
    const name = p.name();
    if (name === "Music" || name === "Music Videos") continue;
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
    playlistCacheTimestamp = now;
    return playlistCache;
  } catch (err) {
    console.error('Failed to get playlists:', err);
    return playlistCache || [];
  }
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
    const { stdout } = await execFileAsync('osascript', ['-e', script]);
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
