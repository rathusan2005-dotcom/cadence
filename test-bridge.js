/**
 * 🧪 Cadence — Bridge Verification Runner
 * Benchmarks latency and validates JXA communication with macOS Music.app.
 */

import {
  APP_VERSION,
  isMusicRunning,
  getState,
  executeAction,
  getArtwork,
  getPlaylists
} from './src/engine/bridge.js';

async function runBenchmark() {
  console.log('🎵 =========================================');
  console.log(`🎵 Cadence Bridge Verification — ${APP_VERSION}`);
  console.log('🎵 =========================================\n');

  // 1. Process Check
  const t0 = performance.now();
  const running = await isMusicRunning();
  const checkTime = (performance.now() - t0).toFixed(2);
  console.log(`[1] isMusicRunning(): ${running} (${checkTime}ms)`);

  if (!running) {
    console.warn('⚠️  Music.app is not running. Please start Music.app to run full verification.');
    return;
  }

  // 2. Playback State Latency Test (Run 3 times to measure average & warm cache)
  console.log('\n[2] Testing getState() performance...');
  const stateTimes = [];
  let latestState = null;

  for (let i = 1; i <= 3; i++) {
    const start = performance.now();
    latestState = await getState();
    const duration = performance.now() - start;
    stateTimes.push(duration);
    console.log(`    Pass ${i}: ${duration.toFixed(2)}ms`);
  }

  const avgStateTime = (stateTimes.reduce((a, b) => a + b, 0) / stateTimes.length).toFixed(2);
  console.log(`    ↳ Average getState() latency: ${avgStateTime}ms`);
  console.log('    ↳ Current Player State:', {
    playerState: latestState.playerState,
    track: latestState.track ? `${latestState.track.name} by ${latestState.track.artist}` : 'None',
    position: `${latestState.position?.toFixed(1)}s`,
    volume: `${latestState.volume}%`,
    shuffle: latestState.shuffle,
    repeat: latestState.repeat,
    currentPlaylist: latestState.currentPlaylist
  });

  // 3. Artwork Extraction & In-Memory Cache Benchmark
  if (latestState.track && latestState.track.id) {
    const trackId = latestState.track.id;
    console.log(`\n[3] Testing getArtwork("${trackId}")...`);
    
    // Cold read (extract from Apple Music)
    const tArtCold = performance.now();
    const coldBuf = await getArtwork(trackId);
    const coldTime = (performance.now() - tArtCold).toFixed(2);
    
    if (coldBuf) {
      console.log(`    Cold extraction: ${coldTime}ms (${(coldBuf.length / 1024).toFixed(1)} KB)`);
      
      // Warm read (in-memory cache hit)
      const tArtWarm = performance.now();
      const warmBuf = await getArtwork(trackId);
      const warmTime = (performance.now() - tArtWarm).toFixed(2);
      console.log(`    Warm cache hit: ${warmTime}ms (${(warmBuf.length / 1024).toFixed(1)} KB)`);
      
      if (coldBuf.length !== warmBuf.length) {
        throw new Error('Cache buffer mismatch!');
      }
    } else {
      console.log('    No embedded artwork found for current track.');
    }
  }

  // 4. Playlists Retrieval & Cache Benchmark
  console.log('\n[4] Testing getPlaylists()...');
  const tPlCold = performance.now();
  const playlists = await getPlaylists(true); // force fresh read
  const plColdTime = (performance.now() - tPlCold).toFixed(2);
  console.log(`    Cold playlists fetch: ${plColdTime}ms (Found ${playlists.length} playlists)`);

  const tPlWarm = performance.now();
  const cachedPlaylists = await getPlaylists(false);
  const plWarmTime = (performance.now() - tPlWarm).toFixed(2);
  console.log(`    Warm playlists cache hit: ${plWarmTime}ms (${cachedPlaylists.length} playlists)`);

  // Sample playlists
  const sample = playlists.slice(0, 3).map(p => `"${p.name}"`).join(', ');
  console.log(`    Sample playlists: ${sample}...`);

  // 5. Non-Disruptive Action Test
  console.log('\n[5] Testing non-disruptive executeAction()...');
  const initialVol = latestState.volume;
  const tAction = performance.now();
  // Safe test: re-assert current volume
  const actionRes = await executeAction('setVolume', { volume: initialVol });
  const actionTime = (performance.now() - tAction).toFixed(2);
  console.log(`    executeAction("setVolume", ${initialVol}): ${actionRes.success ? 'SUCCESS' : 'FAILED'} (${actionTime}ms)`);

  console.log('\n✅ Milestone 1 Bridge Verification complete!');
}

runBenchmark().catch(err => {
  console.error('\n❌ Verification Failed:', err);
  process.exit(1);
});
