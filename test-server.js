/**
 * 🧪 Cadence — Server & WebSocket Verification Runner
 * Validates REST endpoints, artwork streaming, and WebSocket bidirectional messaging.
 */

import { WebSocket } from 'ws';
import { startServer, stopServer } from './src/server/server.js';

const TEST_PORT = 4005;

async function runTest() {
  console.log('🎵 =========================================');
  console.log('🎵 Cadence Server & WebSocket Verification');
  console.log('🎵 =========================================\n');

  console.log(`[1] Starting Cadence Server on port ${TEST_PORT}...`);
  await startServer(TEST_PORT);
  console.log('    ↳ Server booted successfully.\n');

  const baseUrl = `http://localhost:${TEST_PORT}`;

  // 1. Test GET /health
  console.log('[2] Testing GET /health...');
  const tHealth = performance.now();
  const healthRes = await fetch(`${baseUrl}/health`);
  const healthData = await healthRes.json();
  const healthTime = (performance.now() - tHealth).toFixed(2);
  console.log(`    ↳ Status: ${healthRes.status} (${healthTime}ms)`);
  console.log('    ↳ Body:', healthData);
  if (healthData.status !== 'ok') throw new Error('Health check failed');

  // 2. Test GET /api/state
  console.log('\n[3] Testing GET /api/state...');
  const tState = performance.now();
  const stateRes = await fetch(`${baseUrl}/api/state`);
  const stateData = await stateRes.json();
  const stateTime = (performance.now() - tState).toFixed(2);
  console.log(`    ↳ Status: ${stateRes.status} (${stateTime}ms)`);
  console.log('    ↳ Active Track:', stateData.track ? `"${stateData.track.name}" by ${stateData.track.artist}` : 'None');
  console.log('    ↳ Player State:', stateData.playerState, `| Volume: ${stateData.volume}%`);

  // 3. Test GET /api/artwork
  console.log('\n[4] Testing GET /api/artwork...');
  const tArt = performance.now();
  const artUrl = stateData.track?.id ? `${baseUrl}/api/artwork?id=${stateData.track.id}` : `${baseUrl}/api/artwork`;
  const artRes = await fetch(artUrl);
  const artBlob = await artRes.arrayBuffer();
  const artTime = (performance.now() - tArt).toFixed(2);
  const contentType = artRes.headers.get('content-type');
  console.log(`    ↳ Status: ${artRes.status} (${artTime}ms)`);
  console.log(`    ↳ Content-Type: ${contentType}`);
  console.log(`    ↳ Payload Size: ${(artBlob.byteLength / 1024).toFixed(1)} KB`);
  if (!contentType.includes('image/')) throw new Error('Invalid artwork content-type');

  // 4. Test GET /api/playlists
  console.log('\n[5] Testing GET /api/playlists...');
  const tPl = performance.now();
  const plRes = await fetch(`${baseUrl}/api/playlists`);
  const plData = await plRes.json();
  const plTime = (performance.now() - tPl).toFixed(2);
  console.log(`    ↳ Status: ${plRes.status} (${plTime}ms)`);
  console.log(`    ↳ Returned ${plData.length} playlists`);

  // 5. Test POST /api/action
  console.log('\n[6] Testing POST /api/action (setVolume non-destructive)...');
  const tAction = performance.now();
  const currentVol = stateData.volume || 100;
  const actionRes = await fetch(`${baseUrl}/api/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'setVolume', volume: currentVol })
  });
  const actionData = await actionRes.json();
  const actionTime = (performance.now() - tAction).toFixed(2);
  console.log(`    ↳ Status: ${actionRes.status} (${actionTime}ms)`);
  console.log('    ↳ Result:', actionData.success ? 'SUCCESS' : 'FAILED');

  // 6. Test Static Mobile Client Serving (Milestone 3)
  console.log('\n[7] Testing static mobile client serving (/ , /style.css, /app.js)...');
  const indexRes = await fetch(`${baseUrl}/`);
  const indexHtml = await indexRes.text();
  console.log(`    ↳ GET / : Status ${indexRes.status} (Content-Type: ${indexRes.headers.get('content-type')})`);
  if (!indexHtml.includes('Cadence Remote')) throw new Error('index.html content mismatch');

  // Verify Phone Audio Isolation: STRICTLY ZERO <audio> tags
  if (indexHtml.includes('<audio')) {
    throw new Error('VIOLATION: <audio> tag found in index.html! Phone audio isolation compromised.');
  }
  console.log('    ↳ Audio Isolation Verified: ZERO <audio> tags in client HTML.');

  const cssRes = await fetch(`${baseUrl}/style.css`);
  console.log(`    ↳ GET /style.css : Status ${cssRes.status} (${(await cssRes.text()).length} bytes)`);

  const heroRes = await fetch(`${baseUrl}/hero.js`);
  const heroContent = await heroRes.text();
  console.log(`    ↳ GET /hero.js : Status ${heroRes.status} (${heroContent.length} bytes)`);

  const jsRes = await fetch(`${baseUrl}/app.js`);
  const jsContent = await jsRes.text();
  console.log(`    ↳ GET /app.js : Status ${jsRes.status} (${jsContent.length} bytes)`);

  // Test GET /api/playlist-artwork
  const plArtRes = await fetch(`${baseUrl}/api/playlist-artwork?id=NONEXISTENT_TEST_ID`);
  console.log(`    ↳ GET /api/playlist-artwork (404 expected): Status ${plArtRes.status}`);

  // 7. Test WebSocket Connection & Real-time State Updates
  console.log('\n[8] Testing WebSocket connection and message protocol...');
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${TEST_PORT}`);
    let initialReceived = false;

    ws.on('open', () => {
      console.log('    ↳ WebSocket connected successfully.');
    });

    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'STATE_UPDATE') {
        if (!initialReceived) {
          initialReceived = true;
          console.log('    ↳ Received initial handshake STATE_UPDATE:');
          console.log(`       - Player: ${msg.data.playerState}`);
          console.log(`       - Position: ${msg.data.position?.toFixed(1)}s`);
          console.log(`       - Volume: ${msg.data.volume}%`);

          // Test bidirectional command
          const tCmd = performance.now();
          ws.send(JSON.stringify({ action: 'getState' }));

          // Next message will measure round-trip
          ws.once('message', (secondData) => {
            const secondMsg = JSON.parse(secondData.toString());
            const rtt = (performance.now() - tCmd).toFixed(2);
            console.log(`    ↳ Received round-trip STATE_UPDATE for { action: 'getState' } (${rtt}ms)`);
            ws.close();
            resolve();
          });
        }
      }
    });

    ws.on('error', (err) => {
      reject(err);
    });

    setTimeout(() => {
      reject(new Error('WebSocket verification timed out after 5000ms'));
    }, 5000);
  });

  // 7. Clean Shutdown
  console.log('\n[8] Shutting down test server...');
  await stopServer();
  console.log('    ↳ Clean shutdown complete.');

  console.log('\n✅ Milestone 2 & 3 Server, Web Remote & WebSocket Verification PASSED!');
  process.exit(0);
}

runTest().catch(async (err) => {
  console.error('\n❌ Verification Failed:', err);
  await stopServer();
  process.exit(1);
});
