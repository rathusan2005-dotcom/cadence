/**
 * 🎵 Cadence — Smart Priority Queue
 * Host-memory queue of user-queued tracks, persisted to ~/.cadence/queue.json.
 * Items carry stable queue IDs so reorders never depend on list indexes.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_QUEUE = 500;

let items = [];
let persistPath = path.join(os.homedir(), '.cadence', 'queue.json');
const listeners = new Set();

function sanitizeTrack(track) {
  if (!track || !track.id) throw new Error('Missing track id');
  return {
    id: String(track.id),
    name: String(track.name || 'Unknown'),
    artist: String(track.artist || ''),
    album: String(track.album || ''),
    duration: Number(track.duration) || 0
  };
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(persistPath), { recursive: true });
    fs.writeFileSync(persistPath, JSON.stringify(items));
  } catch (err) {
    console.error('[Cadence Queue] persist failed:', err.message);
  }
}

function changed() {
  persist();
  const snap = getQueue();
  for (const fn of listeners) {
    try { fn(snap); } catch (err) { console.error('[Cadence Queue] listener error:', err); }
  }
}

/** Load persisted queue (call once at startup). Optional custom path for tests. */
export function loadQueue(customPath) {
  if (customPath) persistPath = customPath;
  try {
    const parsed = JSON.parse(fs.readFileSync(persistPath, 'utf8'));
    items = Array.isArray(parsed) ? parsed.filter(i => i && i.qid && i.id).slice(0, MAX_QUEUE) : [];
  } catch {
    items = [];
  }
  return getQueue();
}

export function getQueue() {
  return items.map(i => ({ ...i }));
}

export function onQueueChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function makeItem(track) {
  return { qid: crypto.randomUUID(), ...sanitizeTrack(track) };
}

export function playNext(track) {
  if (items.length >= MAX_QUEUE) throw new Error('Queue is full');
  const item = makeItem(track);
  items.unshift(item);
  changed();
  return item;
}

export function playLater(track) {
  if (items.length >= MAX_QUEUE) throw new Error('Queue is full');
  const item = makeItem(track);
  items.push(item);
  changed();
  return item;
}

export function removeItem(qid) {
  const idx = items.findIndex(i => i.qid === qid);
  if (idx === -1) return false;
  items.splice(idx, 1);
  changed();
  return true;
}

/** Move item `qid` so it sits at `toIndex` (clamped) in the queue. */
export function reorder(qid, toIndex) {
  const from = items.findIndex(i => i.qid === qid);
  if (from === -1) return false;
  const to = Math.max(0, Math.min(items.length - 1, Number(toIndex) | 0));
  if (from === to) return true;
  const [moved] = items.splice(from, 1);
  items.splice(to, 0, moved);
  changed();
  return true;
}

export function clearQueue() {
  if (items.length === 0) return;
  items = [];
  changed();
}

/** Remove and return the head of the queue (or null). */
export function shift() {
  if (items.length === 0) return null;
  const head = items.shift();
  changed();
  return head;
}

export function peek() {
  return items.length ? { ...items[0] } : null;
}
