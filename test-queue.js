import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import * as q from './src/engine/queue.js';

q.loadQueue(path.join(os.tmpdir(), `cadence-q-${process.pid}.json`));
const t = id => ({ id, name: `T${id}`, artist: 'A', album: 'B', duration: 100 });
let events = 0;
q.onQueueChange(() => events++);

q.playLater(t('1')); q.playLater(t('2')); q.playNext(t('3'));
assert.deepEqual(q.getQueue().map(i => i.id), ['3', '1', '2']);
const last = q.getQueue()[2];
assert.ok(q.reorder(last.qid, 0));
assert.deepEqual(q.getQueue().map(i => i.id), ['2', '3', '1']);
assert.ok(q.removeItem(q.getQueue()[1].qid));
assert.deepEqual(q.getQueue().map(i => i.id), ['2', '1']);
assert.equal(q.shift().id, '2');
assert.equal(q.removeItem('nope'), false);
assert.throws(() => q.playNext({}));
// persistence round trip
const again = q.loadQueue();
assert.deepEqual(again.map(i => i.id), ['1']);
q.clearQueue();
assert.equal(q.getQueue().length, 0);
assert.ok(events >= 6);
console.log('queue tests passed');
