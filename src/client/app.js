/**
 * 🎵 Cadence — Functional Mobile Web Remote
 * Zero-latency WebSocket client with 60fps timestamp interpolation.
 * Strictly ZERO <audio> tags — all audio remains locked to Mac hardware.
 */

(() => {
  // DOM Elements
  const connectionBadge = document.getElementById('connectionBadge');
  const connectionText = document.getElementById('connectionText');
  const inactiveBanner = document.getElementById('inactiveBanner');
  const launchMusicBtn = document.getElementById('launchMusicBtn');

  const albumArt = document.getElementById('albumArt');
  const trackTitle = document.getElementById('trackTitle');
  const trackArtist = document.getElementById('trackArtist');
  const trackAlbum = document.getElementById('trackAlbum');

  const progressBar = document.getElementById('progressBar');
  const elapsedTime = document.getElementById('elapsedTime');
  const remainingTime = document.getElementById('remainingTime');

  const shuffleBtn = document.getElementById('shuffleBtn');
  const prevBtn = document.getElementById('prevBtn');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const playIcon = document.getElementById('playIcon');
  const pauseIcon = document.getElementById('pauseIcon');
  const nextBtn = document.getElementById('nextBtn');
  const repeatBtn = document.getElementById('repeatBtn');
  const repeatBadge = document.getElementById('repeatBadge');

  const muteBtn = document.getElementById('muteBtn');
  const volHighIcon = document.getElementById('volHighIcon');
  const volMuteIcon = document.getElementById('volMuteIcon');
  const volumeSlider = document.getElementById('volumeSlider');
  const volumePercent = document.getElementById('volumePercent');

  // Application State
  let socket = null;
  let reconnectTimer = null;
  let reconnectAttempts = 0;

  let currentTrackId = null;
  let currentDuration = 0;
  let basePosition = 0;
  let baseTimestamp = Date.now();
  let playerState = 'stopped';
  let isDraggingScrubber = false;
  let isDraggingVolume = false;
  let currentShuffle = false;
  let currentRepeat = 'off';
  let previousVolume = 100;

  // Format seconds to mm:ss
  function formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  // 60fps Scrubber Interpolator
  function updateScrubber() {
    if (playerState === 'playing' && !isDraggingScrubber && currentDuration > 0) {
      const now = Date.now();
      const elapsedSinceUpdate = (now - baseTimestamp) / 1000;
      const interpolatedPos = Math.min(currentDuration, basePosition + elapsedSinceUpdate);

      const percent = (interpolatedPos / currentDuration) * 100;
      progressBar.value = percent;
      elapsedTime.textContent = formatTime(interpolatedPos);
      remainingTime.textContent = `-${formatTime(Math.max(0, currentDuration - interpolatedPos))}`;
    }
    requestAnimationFrame(updateScrubber);
  }
  requestAnimationFrame(updateScrubber);

  // Send WebSocket Command
  function sendCommand(action, payload = {}) {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      console.warn('Socket not connected, action deferred:', action);
      return;
    }
    socket.send(JSON.stringify({ action, ...payload }));
  }

  // Apply State Update from Host
  function applyStateUpdate(data) {
    if (!data) return;

    // 1. Process State
    if (data.isRunning === false) {
      inactiveBanner.classList.remove('hidden');
      trackTitle.textContent = 'Music.app is Closed';
      trackArtist.textContent = 'Tap below to wake';
      trackAlbum.textContent = '';
      albumArt.src = '/api/artwork';
      return;
    } else {
      inactiveBanner.classList.add('hidden');
    }

    // 2. Player State & Transport Icons
    playerState = data.playerState || 'stopped';
    if (playerState === 'playing') {
      playIcon.classList.add('hidden');
      pauseIcon.classList.remove('hidden');
    } else {
      playIcon.classList.remove('hidden');
      pauseIcon.classList.add('hidden');
    }

    // 3. Track Metadata & Artwork
    const track = data.track;
    if (track) {
      trackTitle.textContent = track.name || 'Unknown Title';
      trackArtist.textContent = track.artist || 'Unknown Artist';
      trackAlbum.textContent = track.album || '';

      if (track.id !== currentTrackId) {
        currentTrackId = track.id;
        albumArt.src = `/api/artwork?id=${track.id}&t=${Date.now()}`;
      }
      currentDuration = track.duration || 0;
    } else {
      trackTitle.textContent = 'Not Playing';
      trackArtist.textContent = 'Apple Music Mac Host';
      trackAlbum.textContent = '';
      currentDuration = 0;
      albumArt.src = '/api/artwork';
    }

    // 4. Progress & Scrubber Sync
    basePosition = Number(data.position) || 0;
    baseTimestamp = Number(data.timestamp) || Date.now();

    if (!isDraggingScrubber) {
      if (currentDuration > 0) {
        progressBar.value = (basePosition / currentDuration) * 100;
        elapsedTime.textContent = formatTime(basePosition);
        remainingTime.textContent = `-${formatTime(Math.max(0, currentDuration - basePosition))}`;
      } else {
        progressBar.value = 0;
        elapsedTime.textContent = '0:00';
        remainingTime.textContent = '-0:00';
      }
    }

    // 5. Volume
    if (!isDraggingVolume && typeof data.volume === 'number') {
      volumeSlider.value = data.volume;
      volumePercent.textContent = `${data.volume}%`;
      updateVolumeIcons(data.volume);
    }

    // 6. Shuffle & Repeat
    currentShuffle = Boolean(data.shuffle);
    shuffleBtn.classList.toggle('active', currentShuffle);

    currentRepeat = data.repeat || 'off';
    repeatBtn.classList.toggle('active', currentRepeat !== 'off');
    if (currentRepeat === 'one') {
      repeatBadge.classList.remove('hidden');
    } else {
      repeatBadge.classList.add('hidden');
    }
  }

  function updateVolumeIcons(vol) {
    if (vol === 0) {
      volHighIcon.classList.add('hidden');
      volMuteIcon.classList.remove('hidden');
    } else {
      volHighIcon.classList.remove('hidden');
      volMuteIcon.classList.add('hidden');
    }
  }

  // WebSocket Connection Management
  function connectWebSocket() {
    clearTimeout(reconnectTimer);

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${location.host}`;

    connectionBadge.className = 'connection-pill disconnected';
    connectionText.textContent = 'Connecting...';

    socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      reconnectAttempts = 0;
      connectionBadge.className = 'connection-pill connected';
      connectionText.textContent = 'Connected';
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'STATE_UPDATE') {
          applyStateUpdate(msg.data);
        }
      } catch (err) {
        console.error('Failed to parse WebSocket message:', err);
      }
    };

    socket.onclose = () => {
      connectionBadge.className = 'connection-pill disconnected';
      connectionText.textContent = 'Reconnecting...';

      // Reconnect with backoff (max 5s)
      const delay = Math.min(5000, 1000 * Math.pow(1.5, reconnectAttempts++));
      reconnectTimer = setTimeout(connectWebSocket, delay);
    };

    socket.onerror = (err) => {
      console.warn('WebSocket error:', err);
      socket.close();
    };
  }

  // Instant Reconnection on Phone Unlock / Safari Focus
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        connectWebSocket();
      } else {
        sendCommand('getState');
      }
    }
  });

  // UI Event Listeners
  // 1. Play / Pause with Optimistic Flip
  playPauseBtn.addEventListener('click', () => {
    navigator.vibrate?.(10);
    const nextState = playerState === 'playing' ? 'paused' : 'playing';
    playerState = nextState;
    if (nextState === 'playing') {
      playIcon.classList.add('hidden');
      pauseIcon.classList.remove('hidden');
    } else {
      playIcon.classList.remove('hidden');
      pauseIcon.classList.add('hidden');
    }
    sendCommand('playpause');
  });

  // 2. Previous & Next
  prevBtn.addEventListener('click', () => {
    navigator.vibrate?.(10);
    sendCommand('previous');
  });

  nextBtn.addEventListener('click', () => {
    navigator.vibrate?.(10);
    sendCommand('next');
  });

  // 3. Scrubber Seek
  progressBar.addEventListener('input', () => {
    isDraggingScrubber = true;
    if (currentDuration > 0) {
      const previewPos = (progressBar.value / 100) * currentDuration;
      elapsedTime.textContent = formatTime(previewPos);
      remainingTime.textContent = `-${formatTime(Math.max(0, currentDuration - previewPos))}`;
    }
  });

  progressBar.addEventListener('change', () => {
    if (currentDuration > 0) {
      const targetSeconds = (progressBar.value / 100) * currentDuration;
      basePosition = targetSeconds;
      baseTimestamp = Date.now();
      sendCommand('seek', { position: targetSeconds });
    }
    isDraggingScrubber = false;
  });

  // 4. Volume Slider
  volumeSlider.addEventListener('input', () => {
    isDraggingVolume = true;
    const vol = Number(volumeSlider.value);
    volumePercent.textContent = `${vol}%`;
    updateVolumeIcons(vol);
    sendCommand('setVolume', { volume: vol });
  });

  volumeSlider.addEventListener('change', () => {
    isDraggingVolume = false;
  });

  // 5. Mute / Unmute
  muteBtn.addEventListener('click', () => {
    const current = Number(volumeSlider.value);
    if (current > 0) {
      previousVolume = current;
      volumeSlider.value = 0;
      volumePercent.textContent = '0%';
      updateVolumeIcons(0);
      sendCommand('setVolume', { volume: 0 });
    } else {
      const restored = previousVolume || 50;
      volumeSlider.value = restored;
      volumePercent.textContent = `${restored}%`;
      updateVolumeIcons(restored);
      sendCommand('setVolume', { volume: restored });
    }
  });

  // 6. Shuffle Toggle
  shuffleBtn.addEventListener('click', () => {
    currentShuffle = !currentShuffle;
    shuffleBtn.classList.toggle('active', currentShuffle);
    sendCommand('setShuffle', { shuffle: currentShuffle });
  });

  // 7. Repeat Cycle: off -> all -> one -> off
  repeatBtn.addEventListener('click', () => {
    let nextRepeat = 'off';
    if (currentRepeat === 'off') nextRepeat = 'all';
    else if (currentRepeat === 'all') nextRepeat = 'one';
    else nextRepeat = 'off';

    currentRepeat = nextRepeat;
    repeatBtn.classList.toggle('active', currentRepeat !== 'off');
    repeatBadge.classList.toggle('hidden', currentRepeat !== 'one');
    sendCommand('setRepeat', { repeat: nextRepeat });
  });

  // 8. Wake Music App
  launchMusicBtn.addEventListener('click', () => {
    sendCommand('launchMusic');
  });

  // Boot
  connectWebSocket();
})();
