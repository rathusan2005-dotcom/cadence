/**
 * 🎵 Cadence — Functional Mobile Web Remote & Apple Liquid Glass UI
 * Zero-latency WebSocket client with 60fps timestamp interpolation.
 * Strictly ZERO <audio> tags — all audio remains locked to Mac hardware.
 */

(() => {
  // DOM Elements - Now Playing Sheet
  const Hero = window.CadenceHero;
  const connectionBadge = document.getElementById('connectionBadge');
  const connectionText = document.getElementById('connectionText');
  const npSheetBackdrop = document.getElementById('npSheetBackdrop');
  const npGrabberBtn = document.getElementById('npGrabberBtn');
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

  // DOM Elements - Audio Output Picker
  const outputPickerBtn = document.getElementById('outputPickerBtn');
  const activeOutputLabel = document.getElementById('activeOutputLabel');
  const outputSheetBackdrop = document.getElementById('outputSheetBackdrop');
  const outputSheet = document.getElementById('outputSheet');
  const outputRefreshBtn = document.getElementById('outputRefreshBtn');
  const outputList = document.getElementById('outputList');
  const outputSheetClose = document.getElementById('outputSheetClose');
  const queueToast = document.getElementById('queueToast');

  // DOM Elements - Views & Navigation
  const nowPlayingView = document.getElementById('nowPlayingView');
  const libraryView = document.getElementById('libraryView');
  const playlistDetailView = document.getElementById('playlistDetailView');
  const queueView = document.getElementById('queueView');

  const tabLibrary = document.getElementById('tabLibrary');
  const tabQueue = document.getElementById('tabQueue');
  const bottomTabBar = document.getElementById('bottomTabBar');

  // DOM Elements - Mini Player
  const miniPlayer = document.getElementById('miniPlayer');
  const miniPlayerClickZone = document.getElementById('miniPlayerClickZone');
  const miniArt = document.getElementById('miniArt');
  const miniTitle = document.getElementById('miniTitle');
  const miniArtist = document.getElementById('miniArtist');
  const miniPlayPauseBtn = document.getElementById('miniPlayPauseBtn');
  const miniPlayIcon = document.getElementById('miniPlayIcon');
  const miniPauseIcon = document.getElementById('miniPauseIcon');
  const miniNextBtn = document.getElementById('miniNextBtn');

  // DOM Elements - Library
  const librarySearchInput = document.getElementById('librarySearchInput');
  const searchClearBtn = document.getElementById('searchClearBtn');
  const pinnedSection = document.getElementById('pinnedSection');
  const pinnedList = document.getElementById('pinnedList');
  const recentList = document.getElementById('recentList');
  const playlistsList = document.getElementById('playlistsList');
  const playlistsCount = document.getElementById('playlistsCount');

  // DOM Elements - Playlist Detail
  const playlistBackBtn = document.getElementById('playlistBackBtn');
  const detailNavTitle = document.getElementById('detailNavTitle');
  const playlistPinBtn = document.getElementById('playlistPinBtn');
  const detailPinIcon = document.getElementById('detailPinIcon');
  const detailNavBar = document.getElementById('detailNavBar');
  const detailHero = document.getElementById('detailHero');
  const detailCoverImage = document.getElementById('detailCoverImage');
  const detailCurator = document.getElementById('detailCurator');
  const detailTitle = document.getElementById('detailTitle');
  const detailTracksCount = document.getElementById('detailTracksCount');
  const playlistPlayBtn = document.getElementById('playlistPlayBtn');
  const playlistShuffleBtn = document.getElementById('playlistShuffleBtn');
  const playlistTracksList = document.getElementById('playlistTracksList');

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

  let isNowPlayingOpen = true;
  let activeTab = 'library'; // 'library' | 'playlistDetail' | 'queue' (base workspace behind sheet)
  let cachedPlaylists = [];
  let cachedRecentTracks = [];
  let activePlaylist = null; // currently viewed playlist object
  let pinnedPlaylistIds = new Set(JSON.parse(localStorage.getItem('cadence_pinned_playlists') || '[]'));

  // Format seconds to mm:ss
  function formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  // Generate Vibrant Editorial Gradient from Title (library cards)
  function getPlaylistGradient(name = '') {
    const gradients = [
      'linear-gradient(180deg, rgba(235, 75, 40, 0.55) 0%, rgba(138, 43, 226, 0.45) 45%, rgba(10, 10, 12, 0) 100%)',
      'linear-gradient(180deg, rgba(250, 45, 72, 0.55) 0%, rgba(75, 0, 130, 0.45) 45%, rgba(10, 10, 12, 0) 100%)',
      'linear-gradient(180deg, rgba(0, 180, 216, 0.55) 0%, rgba(114, 9, 183, 0.45) 45%, rgba(10, 10, 12, 0) 100%)',
      'linear-gradient(180deg, rgba(255, 183, 3, 0.5) 0%, rgba(208, 0, 0, 0.45) 45%, rgba(10, 10, 12, 0) 100%)',
      'linear-gradient(180deg, rgba(16, 185, 129, 0.5) 0%, rgba(14, 116, 144, 0.45) 45%, rgba(10, 10, 12, 0) 100%)',
      'linear-gradient(180deg, rgba(192, 38, 211, 0.55) 0%, rgba(67, 56, 202, 0.45) 45%, rgba(10, 10, 12, 0) 100%)'
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const idx = Math.abs(hash) % gradients.length;
    return gradients[idx];
  }

  // Paint a slider's filled portion (progress / volume)
  function setSliderFill(slider) {
    const min = Number(slider.min) || 0;
    const max = Number(slider.max) || 100;
    const pct = max > min ? ((Number(slider.value) - min) / (max - min)) * 100 : 0;
    slider.style.setProperty('--fill', `${pct}%`);
  }

  // 60fps Scrubber Interpolator
  function updateScrubber() {
    if (playerState === 'playing' && !isDraggingScrubber && currentDuration > 0) {
      const now = Date.now();
      const elapsedSinceUpdate = (now - baseTimestamp) / 1000;
      const interpolatedPos = Math.min(currentDuration, basePosition + elapsedSinceUpdate);

      const percent = (interpolatedPos / currentDuration) * 100;
      progressBar.value = percent;
      setSliderFill(progressBar);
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

  // Save Pinned Playlists to LocalStorage
  function savePinnedPlaylists() {
    localStorage.setItem('cadence_pinned_playlists', JSON.stringify(Array.from(pinnedPlaylistIds)));
    renderPinnedPlaylists();
    renderPlaylists();
    updateDetailPinButton();
  }

  function syncHeroTheme() {
    if (isNowPlayingOpen) {
      Hero.setView('nowPlaying', 'np');
    } else if (activeTab === 'playlistDetail') {
      Hero.setView('playlistDetail', 'detail');
    } else {
      Hero.setView(activeTab, null);
    }
  }

  function clearSheetDragStyles() {
    nowPlayingView.classList.remove('dragging');
    nowPlayingView.style.transform = '';
    npSheetBackdrop.style.opacity = '';
    npSheetBackdrop.style.transition = '';
  }

  function openNowPlaying() {
    isNowPlayingOpen = true;
    clearSheetDragStyles();
    nowPlayingView.classList.add('open');
    npSheetBackdrop.classList.add('open');
    nowPlayingView.setAttribute('aria-hidden', 'false');
    syncHeroTheme();
    requestAnimationFrame(() => Hero.setMarquee(trackTitle, trackTitle.dataset.text || 'Not Playing'));
  }

  function closeNowPlaying() {
    isNowPlayingOpen = false;
    clearSheetDragStyles();
    nowPlayingView.classList.remove('open');
    npSheetBackdrop.classList.remove('open');
    nowPlayingView.setAttribute('aria-hidden', 'true');
    if (activeTab === 'library' && cachedPlaylists.length === 0) {
      loadLibraryData();
    }
    syncHeroTheme();
  }

  // Base Workspace Navigation ('library' | 'playlistDetail' | 'queue')
  function switchTab(tab) {
    activeTab = tab;
    document.documentElement.dataset.baseView = tab;

    libraryView.classList.toggle('hidden', tab !== 'library');
    playlistDetailView.classList.toggle('hidden', tab !== 'playlistDetail');
    queueView.classList.toggle('hidden', tab !== 'queue');
    miniPlayer.classList.remove('hidden');

    tabLibrary.classList.toggle('active', tab === 'library' || tab === 'playlistDetail');
    tabQueue.classList.toggle('active', tab === 'queue');

    if (tab === 'queue') {
      window.CadenceQueue?.refreshUpcoming();
    } else if (tab === 'library' && cachedPlaylists.length === 0) {
      loadLibraryData();
    }

    syncHeroTheme();
  }

  // Apply State Update from Host
  function applyStateUpdate(data) {
    if (!data) return;

    // 1. Process State
    if (data.isRunning === false) {
      inactiveBanner.classList.remove('hidden');
      Hero.setMarquee(trackTitle, 'Music.app is Closed');
      trackArtist.textContent = 'Tap below to wake';
      trackAlbum.textContent = '';
      albumArt.src = '/api/artwork';
      miniTitle.textContent = 'Music.app is Closed';
      miniArtist.textContent = 'Tap to wake';
      miniArt.src = '/api/artwork';
      return;
    } else {
      inactiveBanner.classList.add('hidden');
    }

    // 2. Player State & Transport Icons
    playerState = data.playerState || 'stopped';
    const isPlaying = playerState === 'playing';

    if (isPlaying) {
      playIcon.classList.add('hidden');
      pauseIcon.classList.remove('hidden');
      miniPlayIcon.classList.add('hidden');
      miniPauseIcon.classList.remove('hidden');
    } else {
      playIcon.classList.remove('hidden');
      pauseIcon.classList.add('hidden');
      miniPlayIcon.classList.remove('hidden');
      miniPauseIcon.classList.add('hidden');
    }

    // 3. Track Metadata & Artwork
    const track = data.track;
    if (track) {
      Hero.setMarquee(trackTitle, track.name || 'Unknown Title');
      trackArtist.textContent = track.artist || 'Unknown Artist';
      trackAlbum.textContent = track.album || '';

      miniTitle.textContent = track.name || 'Unknown Title';
      miniArtist.textContent = track.artist || 'Unknown Artist';

      if (track.id !== currentTrackId) {
        currentTrackId = track.id;
        const artUrl = `/api/artwork?id=${track.id}&t=${Date.now()}`;
        albumArt.src = artUrl;
        miniArt.src = artUrl;
        updateTracklistActiveItem();
      }
      currentDuration = track.duration || 0;
    } else {
      Hero.setMarquee(trackTitle, 'Not Playing');
      trackArtist.textContent = 'Apple Music Mac Host';
      trackAlbum.textContent = '';
      miniTitle.textContent = 'Not Playing';
      miniArtist.textContent = 'Apple Music Mac Host';
      currentDuration = 0;
      albumArt.src = '/api/artwork';
      miniArt.src = '/api/artwork';
    }

    // 4. Progress & Scrubber Sync
    basePosition = Number(data.position) || 0;
    baseTimestamp = Number(data.timestamp) || Date.now();

    if (!isDraggingScrubber) {
      if (currentDuration > 0) {
        progressBar.value = (basePosition / currentDuration) * 100;
        setSliderFill(progressBar);
        elapsedTime.textContent = formatTime(basePosition);
        remainingTime.textContent = `-${formatTime(Math.max(0, currentDuration - basePosition))}`;
      } else {
        progressBar.value = 0;
        setSliderFill(progressBar);
        elapsedTime.textContent = '0:00';
        remainingTime.textContent = '-0:00';
      }
    }

    // 5. Volume
    if (!isDraggingVolume && typeof data.volume === 'number') {
      volumeSlider.value = data.volume;
      setSliderFill(volumeSlider);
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

  // Update active track indicator in open playlist tracklist
  function updateTracklistActiveItem() {
    const rows = playlistTracksList.querySelectorAll('.track-row');
    rows.forEach(row => {
      const trackId = row.dataset.trackId;
      const isCurrent = trackId === currentTrackId;
      row.classList.toggle('playing', isCurrent);
      const eq = row.querySelector('.track-equalizer');
      if (eq) {
        eq.style.display = isCurrent && playerState === 'playing' ? 'flex' : 'none';
      }
    });
  }

  let connectionHideTimer = null;

  function setConnectionUI(connected, label) {
    clearTimeout(connectionHideTimer);
    connectionBadge.className = connected ? 'connection-pill connected' : 'connection-pill disconnected';
    connectionText.textContent = label;
    if (connected) {
      connectionHideTimer = setTimeout(() => {
        connectionBadge.classList.add('pill-hidden');
      }, 1400);
    }
  }

  // WebSocket Connection Management
  function connectWebSocket() {
    clearTimeout(reconnectTimer);

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${location.host}`;

    setConnectionUI(false, 'Connecting...');

    socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      reconnectAttempts = 0;
      setConnectionUI(true, 'Connected');
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'STATE_UPDATE') {
          applyStateUpdate(msg.data);
          window.CadenceQueue?.onState(msg.data);
        } else if (msg.type === 'QUEUE_UPDATE') {
          window.CadenceQueue?.setQueue(msg.data);
        }
      } catch (err) {
        console.error('Failed to parse WebSocket message:', err);
      }
    };

    socket.onclose = () => {
      setConnectionUI(false, 'Reconnecting...');

      const delay = Math.min(5000, 1000 * Math.pow(1.5, reconnectAttempts++));
      reconnectTimer = setTimeout(connectWebSocket, delay);
    };

    socket.onerror = (err) => {
      console.warn('WebSocket error:', err);
      socket.close();
    };
  }

  // Instant Reconnection & State Sync on Phone Unlock / Safari Focus / PWA Resume
  async function syncStateImmediately() {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const state = await res.json();
        applyStateUpdate(state);
        window.CadenceQueue?.onState(state);
      }
    } catch (e) {
      // Offline or connecting
    }
  }

  function handleResume() {
    // 1. Immediately fetch REST snapshot (<20ms) while WebSocket establishes
    syncStateImmediately();

    // 2. Resume / reconnect WebSocket if dead
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      connectWebSocket();
    } else {
      sendCommand('getState');
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      handleResume();
    }
  });

  window.addEventListener('pageshow', (event) => {
    handleResume();
  });

  // Remember host location in localStorage
  try {
    localStorage.setItem('cadence_last_host', location.host);
  } catch(e) {}

  // Load Library Data (Playlists + Recent)
  let libraryLoadPromise = null;
  async function loadLibraryData() {
    if (libraryLoadPromise) return libraryLoadPromise;
    libraryLoadPromise = (async () => {
      try {
        const [playlistsRes, recentRes] = await Promise.all([
          fetch('/api/playlists').then(r => r.json()),
          fetch('/api/recent?limit=15').then(r => r.json())
        ]);

        cachedPlaylists = Array.isArray(playlistsRes) ? playlistsRes : [];
        cachedRecentTracks = Array.isArray(recentRes) ? recentRes : [];

        playlistsCount.textContent = `${cachedPlaylists.length} playlists`;
        renderPinnedPlaylists();
        renderRecentTracks();
        renderPlaylists();
      } catch (err) {
        console.error('Error loading library data:', err);
        playlistsList.innerHTML = '<div class="loading-placeholder">Failed to load playlists. Tap to retry.</div>';
      } finally {
        libraryLoadPromise = null;
      }
    })();
    return libraryLoadPromise;
  }

  // Render Pinned Playlists Shelf
  function renderPinnedPlaylists() {
    const pinned = cachedPlaylists.filter(p => pinnedPlaylistIds.has(p.id));
    if (pinned.length === 0) {
      pinnedSection.classList.add('hidden');
      return;
    }

    pinnedSection.classList.remove('hidden');
    pinnedList.innerHTML = '';

    pinned.forEach(p => {
      const card = document.createElement('div');
      card.className = 'music-card pinned-card';
      const gradient = getPlaylistGradient(p.name);
      const thumbHtml = p.firstTrackId
        ? `<img class="music-card-img" src="/api/artwork?id=${p.firstTrackId}" alt="${escapeHtml(p.name)}" loading="lazy">`
        : `<span class="pinned-fallback-icon">🎵</span>`;

      card.innerHTML = `
        <div class="music-card-thumb-frame" style="background: ${gradient}; display: flex; align-items: center; justify-content: center;">
          ${thumbHtml}
          <button type="button" class="pinned-overlay-btn pinned-play-btn" aria-label="Play ${escapeHtml(p.name)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.6 5.6L18.8 12L7.6 18.4Z" fill="currentColor"/></svg>
          </button>
          <button type="button" class="pinned-overlay-btn pinned-star-btn" aria-label="Unpin ${escapeHtml(p.name)}">★</button>
        </div>
        <div class="music-card-title">${escapeHtml(p.name)}</div>
        <div class="music-card-subtitle">${p.tracksCount ? p.tracksCount + ' songs' : 'Playlist'}</div>
      `;

      card.querySelector('.pinned-play-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        navigator.vibrate?.(12);
        sendCommand('playPlaylist', { playlistId: p.id });
      });

      card.querySelector('.pinned-star-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        navigator.vibrate?.(10);
        pinnedPlaylistIds.delete(p.id);
        savePinnedPlaylists();
      });

      card.addEventListener('click', () => openPlaylistDetail(p));
      pinnedList.appendChild(card);
    });
  }

  // Render Recently Added Shelf (Grouped strictly by Album Title into 3-Row CarPlay / Apple TV Grid)
  function renderRecentTracks() {
    if (!cachedRecentTracks || cachedRecentTracks.length === 0) {
      recentList.innerHTML = '<div class="loading-placeholder">No recent items</div>';
      return;
    }

    // Group tracks strictly by Album Title
    const seen = new Set();
    const recentAlbums = [];

    cachedRecentTracks.forEach(t => {
      const albumTitle = (t.album || t.name || '').trim();
      if (!albumTitle) return;
      const key = albumTitle.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        // Primary artist clean up (e.g. "Anirudh Ravichander & ..." -> "Anirudh Ravichander")
        const primaryArtist = (t.artist || 'Unknown Artist').split(/[,&]/)[0].trim();
        recentAlbums.push({
          album: albumTitle,
          artist: primaryArtist,
          firstTrackId: t.id,
          isAlbum: Boolean(t.album)
        });
      }
    });

    recentList.innerHTML = '';
    recentAlbums.forEach(item => {
      const tile = document.createElement('div');
      tile.className = 'recent-album-item';
      tile.innerHTML = `
        <div class="recent-album-thumb">
          <img src="/api/artwork?id=${item.firstTrackId}" alt="${escapeHtml(item.album)}" loading="lazy">
        </div>
        <div class="recent-album-info">
          <div class="recent-album-name">${escapeHtml(item.album)}</div>
          <div class="recent-album-artist">${escapeHtml(item.artist)}</div>
        </div>
      `;

      // Tap opens Album Detail Preview
      tile.addEventListener('click', () => {
        navigator.vibrate?.(10);
        openAlbumDetail(item);
      });

      recentList.appendChild(tile);
    });
  }

  // ── Detail hero helpers (shared by album + playlist) ─────────────────────
  let detailLoadToken = 0;      // invalidates stale async loads when the user navigates quickly
  let detailObjectUrl = null;   // blob URL for Music.app cover / mosaic (revoked on next open)

  function setDetailArt(src, isObjectUrl = false) {
    if (detailObjectUrl) URL.revokeObjectURL(detailObjectUrl);
    detailObjectUrl = isObjectUrl ? src : null;
    detailCoverImage.src = src;
  }

  function resetDetailHero() {
    if (detailObjectUrl) { URL.revokeObjectURL(detailObjectUrl); detailObjectUrl = null; }
    detailCoverImage.removeAttribute('src');
    Hero.resetTheme('detail');
    playlistDetailView.scrollTop = 0;
    onDetailScroll();
  }

  // Pinned-hero scroll behaviour: fade/scale the art and reveal the nav title as the sheet slides over
  let detailScrollRaf = 0;
  function onDetailScroll() {
    if (detailScrollRaf) return;
    detailScrollRaf = requestAnimationFrame(() => {
      detailScrollRaf = 0;
      const y = playlistDetailView.scrollTop;
      const h = detailHero.offsetHeight || 1;
      detailHero.style.setProperty('--hero-progress', Math.min(1, Math.max(0, y / (h * 0.75))).toFixed(3));
      detailNavBar.classList.toggle('scrolled', y > h - 110);
    });
  }
  playlistDetailView.addEventListener('scroll', onDetailScroll, { passive: true });

  // Up to 4 covers for the fallback mosaic — one per distinct album where possible
  function pickMosaicTrackIds(tracks) {
    const seen = new Set();
    const ids = [];
    for (const t of tracks) {
      const key = (t.album || t.id).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      ids.push(t.id);
      if (ids.length === 4) break;
    }
    for (const t of tracks) { // not enough distinct albums — top up from the start of the list
      if (ids.length >= 4) break;
      if (!ids.includes(t.id)) ids.push(t.id);
    }
    return ids;
  }

  // Open Album Detail Screen (Reuses the full-bleed hero layout)
  async function openAlbumDetail(albumItem) {
    activePlaylist = { id: albumItem.firstTrackId, name: albumItem.album, artist: albumItem.artist, isAlbum: true };
    const token = ++detailLoadToken;
    switchTab('playlistDetail');
    resetDetailHero();

    detailNavTitle.textContent = albumItem.album;
    detailTitle.textContent = albumItem.album;
    detailCurator.textContent = albumItem.artist || '';
    detailTracksCount.textContent = 'Album';

    // Hide pin button for albums
    playlistPinBtn.style.display = 'none';

    // Album cover = the album's artwork, straight from Music.app
    setDetailArt(`/api/artwork?id=${encodeURIComponent(albumItem.firstTrackId)}`);

    playlistTracksList.innerHTML = '<div class="loading-placeholder">Loading album tracks...</div>';

    try {
      const tracks = await fetch(`/api/albums/${encodeURIComponent(albumItem.album)}/tracks`).then(r => r.json());
      if (token !== detailLoadToken) return;
      detailTracksCount.textContent = `${tracks.length} songs`;
      renderPlaylistTracks(Array.isArray(tracks) ? tracks : []);
    } catch (err) {
      console.error('Failed to load album tracks:', err);
      if (token === detailLoadToken) {
        playlistTracksList.innerHTML = '<div class="loading-placeholder">Failed to load album tracks</div>';
      }
    }
  }

  // Helper to render a single playlist row
  function renderPlaylistRow(p) {
    const row = document.createElement('div');
    row.className = 'playlist-row';
    const isPinned = pinnedPlaylistIds.has(p.id);
    const gradient = getPlaylistGradient(p.name);
    const thumbHtml = p.firstTrackId
      ? `<img src="/api/artwork?id=${p.firstTrackId}" alt="${escapeHtml(p.name)}" loading="lazy">`
      : `<span>🎵</span>`;

    row.innerHTML = `
      <div class="playlist-row-thumb" style="background: ${gradient}">${thumbHtml}</div>
      <div class="playlist-row-info">
        <div class="playlist-row-name">${escapeHtml(p.name)}${p.tracksCount ? ` <span class="playlist-row-count">(${p.tracksCount})</span>` : ''}</div>
        <div class="playlist-row-tracks"></div>
      </div>
      <div class="playlist-row-actions">
        <button class="btn-pin ${isPinned ? 'pinned' : ''}" aria-label="Pin Playlist">
          ${isPinned ? '★' : '☆'}
        </button>
        <button class="btn-quick-play" aria-label="Play Playlist">
          <svg viewBox="0 0 24 24"><path d="M7.6 5.6L18.8 12L7.6 18.4Z" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/></svg>
        </button>
      </div>
    `;

    // Open detail on row click
    row.addEventListener('click', (e) => {
      if (e.target.closest('.btn-pin') || e.target.closest('.btn-quick-play')) return;
      openPlaylistDetail(p);
    });

    // Pin button
    row.querySelector('.btn-pin').addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.vibrate?.(10);
      if (pinnedPlaylistIds.has(p.id)) {
        pinnedPlaylistIds.delete(p.id);
      } else {
        pinnedPlaylistIds.add(p.id);
      }
      savePinnedPlaylists();
    });

    // Quick play button
    row.querySelector('.btn-quick-play').addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.vibrate?.(12);
      sendCommand('playPlaylist', { playlistId: p.id });
    });

    return row;
  }

  // Render All Playlists (Organized by Folders + Root)
  function renderPlaylists(query = '') {
    const filter = query.trim().toLowerCase();
    const filtered = filter
      ? cachedPlaylists.filter(p => p.name.toLowerCase().includes(filter) || (p.folder && p.folder.toLowerCase().includes(filter)))
      : cachedPlaylists;

    if (filtered.length === 0) {
      playlistsList.innerHTML = `<div class="loading-placeholder">No playlists matching "${escapeHtml(query)}"</div>`;
      return;
    }

    playlistsList.innerHTML = '';

    // If searching, show flat list for quick scanning
    if (filter) {
      filtered.forEach(p => {
        const row = renderPlaylistRow(p);
        if (p.folder) {
          const sub = row.querySelector('.playlist-row-tracks');
          sub.textContent = `📁 ${p.folder} • ${p.tracksCount ? p.tracksCount + ' songs' : 'Playlist'}`;
        }
        playlistsList.appendChild(row);
      });
      return;
    }

    // Separate Root Playlists vs Folders
    const rootPlaylists = [];
    const folderMap = new Map(); // folderName -> array of playlists

    filtered.forEach(p => {
      if (!p.folder) {
        rootPlaylists.push(p);
      } else {
        if (!folderMap.has(p.folder)) {
          folderMap.set(p.folder, []);
        }
        folderMap.get(p.folder).push(p);
      }
    });

    // 1. Render Root Playlists First
    rootPlaylists.forEach(p => {
      playlistsList.appendChild(renderPlaylistRow(p));
    });

    // 2. Render Collapsible Folders
    folderMap.forEach((playlists, folderName) => {
      const folderCard = document.createElement('div');
      folderCard.className = 'folder-card';

      folderCard.innerHTML = `
        <div class="folder-header">
          <div class="folder-title-wrap">
            <span class="folder-icon">📁</span>
            <span class="folder-name">${escapeHtml(folderName)}</span>
            <span class="folder-badge">${playlists.length}</span>
          </div>
          <span class="folder-chevron">▶</span>
        </div>
        <div class="folder-content"></div>
      `;

      const content = folderCard.querySelector('.folder-content');
      playlists.forEach(p => {
        content.appendChild(renderPlaylistRow(p));
      });

      folderCard.querySelector('.folder-header').addEventListener('click', () => {
        navigator.vibrate?.(8);
        folderCard.classList.toggle('expanded');
      });

      playlistsList.appendChild(folderCard);
    });
  }

  // Open Playlist Detail Screen
  async function openPlaylistDetail(playlist) {
    activePlaylist = playlist;
    const token = ++detailLoadToken;
    switchTab('playlistDetail');
    resetDetailHero();

    detailNavTitle.textContent = playlist.name;
    detailTitle.textContent = playlist.name;
    detailCurator.textContent = 'Playlist';
    detailTracksCount.textContent = playlist.tracksCount ? `${playlist.tracksCount} songs` : '';
    playlistPinBtn.style.display = 'flex';
    updateDetailPinButton();

    playlistTracksList.innerHTML = '<div class="loading-placeholder">Loading songs...</div>';

    // Kick off the tracks fetch and the Music.app cover probe in parallel
    const tracksPromise = fetch(`/api/playlists/${encodeURIComponent(playlist.id)}/tracks`)
      .then(r => r.json())
      .then(t => (Array.isArray(t) ? t : []));

    // 1) Dedicated playlist cover (if user set a custom image in Music.app)
    // 2) Lead track's high-res artwork (single full-bleed cinematic cover)
    // 3) Vinyl placeholder if playlist has 0 tracks
    (async () => {
      try {
        const res = await fetch(`/api/playlist-artwork?id=${encodeURIComponent(playlist.id)}`);
        if (token !== detailLoadToken) return;
        if (res.ok) {
          const blob = await res.blob();
          if (token === detailLoadToken) {
            setDetailArt(URL.createObjectURL(blob), true);
            return;
          }
        }
      } catch (err) {
        // Fallback to track artwork
      }

      // Single cinematic cover from the lead track
      if (playlist.firstTrackId) {
        setDetailArt(`/api/artwork?id=${encodeURIComponent(playlist.firstTrackId)}`);
        return;
      }

      try {
        const tracks = await tracksPromise;
        if (token !== detailLoadToken) return;
        if (tracks.length > 0 && tracks[0].id) {
          setDetailArt(`/api/artwork?id=${encodeURIComponent(tracks[0].id)}`);
        } else {
          setDetailArt('/api/artwork?id=none');
        }
      } catch (err) {
        setDetailArt('/api/artwork?id=none');
      }
    })();

    try {
      const tracks = await tracksPromise;
      if (token !== detailLoadToken) return;
      renderPlaylistTracks(tracks);
    } catch (err) {
      console.error('Failed to load playlist tracks:', err);
      if (token === detailLoadToken) {
        playlistTracksList.innerHTML = '<div class="loading-placeholder">Failed to load songs</div>';
      }
    }
  }

  // Render Tracks in Playlist Detail Screen
  function renderPlaylistTracks(tracks) {
    if (!tracks || tracks.length === 0) {
      playlistTracksList.innerHTML = '<div class="loading-placeholder">No songs found in playlist</div>';
      return;
    }

    playlistTracksList.innerHTML = '';
    const isAlbum = Boolean(activePlaylist?.isAlbum);
    const albumArtist = (activePlaylist?.artist || '').toLowerCase();
    tracks.forEach((t, idx) => {
      const row = document.createElement('div');
      row.className = 'track-row';
      row.dataset.trackId = t.id;
      const isCurrent = t.id === currentTrackId;
      if (isCurrent) row.classList.add('playing');

      // Albums: track numbers (art would repeat the hero). Playlists: per-track thumbnails.
      const lead = isAlbum
        ? `<div class="track-index">${idx + 1}</div>`
        : `<div class="track-thumb">
            <img src="/api/artwork?id=${t.id}" alt="${escapeHtml(t.name)}" loading="lazy">
          </div>`;
      // On albums only name the artist when it differs from the album artist (features, compilations)
      const showArtist = !isAlbum || (t.artist || '').toLowerCase() !== albumArtist;

      row.innerHTML = `
        ${lead}
        <div class="track-info">
          <div class="track-name">${escapeHtml(t.name)}</div>
          ${showArtist ? `<div class="track-by">${escapeHtml(t.artist || 'Unknown')}</div>` : ''}
        </div>
        <div class="track-equalizer" style="display: ${isCurrent && playerState === 'playing' ? 'flex' : 'none'};">
          <div class="eq-bar"></div>
          <div class="eq-bar"></div>
          <div class="eq-bar"></div>
        </div>
        <div class="track-duration">${formatTime(t.duration)}</div>
        <button class="track-more" aria-label="Track actions">•••</button>
      `;

      row.querySelector('.track-more').addEventListener('click', (e) => {
        e.stopPropagation();
        window.CadenceQueue?.openTrackMenu({ ...t, album: t.album || (activePlaylist?.isAlbum ? activePlaylist.name : '') });
      });

      row.addEventListener('click', () => {
        navigator.vibrate?.(10);
        if (activePlaylist?.isAlbum) {
          sendCommand('playAlbum', { album: activePlaylist.name, trackId: t.id });
        } else {
          sendCommand('playTrack', { trackId: t.id, playlistId: activePlaylist?.id });
        }
      });

      playlistTracksList.appendChild(row);
    });
  }

  function updateDetailPinButton() {
    if (!activePlaylist) return;
    const isPinned = pinnedPlaylistIds.has(activePlaylist.id);
    detailPinIcon.textContent = isPinned ? '★' : '☆';
    detailPinIcon.style.color = isPinned ? '#ffd60a' : 'inherit';
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // UI Event Listeners - Now Playing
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
    sendCommand('playPause');
  });

  miniPlayPauseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    navigator.vibrate?.(10);
    const nextState = playerState === 'playing' ? 'paused' : 'playing';
    playerState = nextState;
    if (nextState === 'playing') {
      miniPlayIcon.classList.add('hidden');
      miniPauseIcon.classList.remove('hidden');
    } else {
      miniPlayIcon.classList.remove('hidden');
      miniPauseIcon.classList.add('hidden');
    }
    sendCommand('playPause');
  });

  miniPlayerClickZone.addEventListener('click', openNowPlaying);
  document.querySelector('.queue-hero-card')?.addEventListener('click', openNowPlaying);
  npGrabberBtn.addEventListener('click', closeNowPlaying);

  // Now Playing gestures: swipe down = dismiss sheet; swipe left/right on artwork or title (and above) = next/previous track
  (() => {
    const trackDetailsEl = nowPlayingView.querySelector('.track-details');
    const heroArtEl = nowPlayingView.querySelector('.hero-art');
    let startX = 0, startY = 0, lastX = 0, lastY = 0, lastTime = 0;
    let currentDx = 0, currentDy = 0, velocityX = 0, velocityY = 0;
    let canTrackSwipe = false;
    let gesture = 'ignored'; // 'pending' | 'sheet' | 'track' | 'ignored'

    const setTrackShift = (dx, animate) => {
      const fade = Math.max(0.45, 1 - Math.abs(dx) / 260);
      const artFade = Math.max(0.72, 1 - Math.abs(dx) / 420);
      if (trackDetailsEl) {
        trackDetailsEl.style.transition = animate ? 'transform 0.45s var(--sheet-ease), opacity 0.45s ease' : 'none';
        trackDetailsEl.style.transform = dx ? `translate3d(${dx * 0.4}px, 0, 0)` : '';
        trackDetailsEl.style.opacity = dx ? String(fade) : '';
      }
      if (heroArtEl) {
        heroArtEl.style.transition = animate ? 'transform 0.45s var(--sheet-ease), opacity 0.45s ease' : 'none';
        heroArtEl.style.transform = dx ? `translate3d(${dx * 0.16}px, 0, 0)` : '';
        heroArtEl.style.opacity = dx ? String(artFade) : '';
      }
    };

    nowPlayingView.addEventListener('touchstart', (e) => {
      if (!isNowPlayingOpen || e.touches.length !== 1) {
        gesture = 'ignored';
        return;
      }
      // Sliders keep their own drag; they must never dismiss the sheet or skip tracks
      if (e.target.closest('input, .slider-container')) {
        gesture = 'ignored';
        return;
      }
      const touch = e.touches[0];
      startX = lastX = touch.clientX;
      startY = lastY = touch.clientY;
      lastTime = performance.now();
      currentDx = currentDy = velocityX = velocityY = 0;

      // Track skip only allowed on artwork (.hero), track title block (.track-details), or above the title bottom edge
      const inLowerControls = Boolean(e.target.closest('.scrubber-section, .transport-controls, .volume-section, .np-output-row'));
      const inHeroOrTitle = Boolean(e.target.closest('.hero, .track-details'));
      const titleRect = trackDetailsEl?.getBoundingClientRect();
      const aboveTitleBottom = titleRect ? touch.clientY <= titleRect.bottom + 4 : false;
      canTrackSwipe = !inLowerControls && (inHeroOrTitle || aboveTitleBottom);

      gesture = 'pending';
    }, { passive: true });

    nowPlayingView.addEventListener('touchmove', (e) => {
      if (gesture === 'ignored' || !isNowPlayingOpen || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (gesture === 'pending') {
        if (Math.hypot(dx, dy) < 10) return;
        if (dy > 10 && dy > Math.abs(dx) * 1.15) {
          gesture = 'sheet';
          nowPlayingView.classList.add('dragging');
          npSheetBackdrop.style.transition = 'none';
        } else if (canTrackSwipe && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          gesture = 'track';
        } else {
          gesture = 'ignored';
          return;
        }
      }

      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      const dt = now - lastTime;
      if (dt > 0) {
        velocityX = (touch.clientX - lastX) / dt;
        velocityY = (touch.clientY - lastY) / dt;
      }
      lastX = touch.clientX;
      lastY = touch.clientY;
      lastTime = now;

      if (gesture === 'sheet') {
        currentDy = Math.max(0, dy);
        nowPlayingView.style.transform = `translate3d(0, ${currentDy}px, 0)`;
        const sheetH = nowPlayingView.offsetHeight || window.innerHeight || 800;
        const progress = Math.min(1, currentDy / sheetH);
        npSheetBackdrop.style.opacity = String(Math.max(0, 1 - progress * 0.9));
      } else {
        currentDx = dx;
        setTrackShift(currentDx, false);
      }
    }, { passive: false });

    const finishDrag = (e) => {
      const was = gesture;
      gesture = 'ignored';
      if (was === 'sheet') {
        const isDismiss = e.type === 'touchend' && (currentDy > 130 || (currentDy > 45 && velocityY > 0.45));
        if (isDismiss) {
          navigator.vibrate?.(10);
          closeNowPlaying();
        } else {
          openNowPlaying();
        }
      } else if (was === 'track') {
        const commit = e.type === 'touchend' && (Math.abs(currentDx) > 56 || (Math.abs(currentDx) > 24 && Math.abs(velocityX) > 0.4));
        setTrackShift(0, true);
        if (commit) {
          navigator.vibrate?.(12);
          if (currentDx < 0) sendCommand('next');
          else sendCommand('previous', { force: true });
        }
      }
    };

    nowPlayingView.addEventListener('touchend', finishDrag, { passive: true });
    nowPlayingView.addEventListener('touchcancel', finishDrag, { passive: true });
  })();

  miniNextBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    navigator.vibrate?.(10);
    sendCommand('next');
  });

  nextBtn.addEventListener('click', () => {
    navigator.vibrate?.(10);
    sendCommand('next');
  });

  prevBtn.addEventListener('click', () => {
    navigator.vibrate?.(10);
    sendCommand('previous');
  });

  shuffleBtn.addEventListener('click', () => {
    navigator.vibrate?.(10);
    currentShuffle = !currentShuffle;
    shuffleBtn.classList.toggle('active', currentShuffle);
    sendCommand('setShuffle', { shuffle: currentShuffle });
  });

  repeatBtn.addEventListener('click', () => {
    navigator.vibrate?.(10);
    const modes = ['off', 'all', 'one'];
    const nextIdx = (modes.indexOf(currentRepeat) + 1) % modes.length;
    currentRepeat = modes[nextIdx];
    repeatBtn.classList.toggle('active', currentRepeat !== 'off');
    repeatBadge.classList.toggle('hidden', currentRepeat !== 'one');
    sendCommand('setRepeat', { repeat: currentRepeat });
  });

  // Scrubber events
  progressBar.addEventListener('input', () => {
    isDraggingScrubber = true;
    setSliderFill(progressBar);
    if (currentDuration > 0) {
      const dragPos = (progressBar.value / 100) * currentDuration;
      elapsedTime.textContent = formatTime(dragPos);
      remainingTime.textContent = `-${formatTime(Math.max(0, currentDuration - dragPos))}`;
    }
  });

  progressBar.addEventListener('change', () => {
    if (currentDuration > 0) {
      const targetPos = (progressBar.value / 100) * currentDuration;
      basePosition = targetPos;
      baseTimestamp = Date.now();
      sendCommand('seek', { position: targetPos });
    }
    setTimeout(() => { isDraggingScrubber = false; }, 200);
  });

  // Volume slider events
  volumeSlider.addEventListener('input', () => {
    isDraggingVolume = true;
    setSliderFill(volumeSlider);
    const vol = Number(volumeSlider.value);
    volumePercent.textContent = `${vol}%`;
    updateVolumeIcons(vol);
  });

  volumeSlider.addEventListener('change', () => {
    const vol = Number(volumeSlider.value);
    sendCommand('setVolume', { volume: vol });
    setTimeout(() => { isDraggingVolume = false; }, 200);
  });

  muteBtn.addEventListener('click', () => {
    navigator.vibrate?.(10);
    const currentVol = Number(volumeSlider.value);
    if (currentVol > 0) {
      previousVolume = currentVol;
      volumeSlider.value = 0;
      setSliderFill(volumeSlider);
      volumePercent.textContent = '0%';
      updateVolumeIcons(0);
      sendCommand('setVolume', { volume: 0 });
    } else {
      const restore = previousVolume || 50;
      volumeSlider.value = restore;
      setSliderFill(volumeSlider);
      volumePercent.textContent = `${restore}%`;
      updateVolumeIcons(restore);
      sendCommand('setVolume', { volume: restore });
    }
  });

  launchMusicBtn.addEventListener('click', () => {
    sendCommand('launchMusic');
  });

  // Tab Navigation listeners (Base 2-Tab Workspace: Library & Queue)
  tabLibrary.addEventListener('click', () => switchTab('library'));
  tabQueue.addEventListener('click', () => switchTab('queue'));

  // Playlist Detail listeners
  playlistBackBtn.addEventListener('click', () => switchTab('library'));
  playlistPinBtn.addEventListener('click', () => {
    if (!activePlaylist) return;
    navigator.vibrate?.(10);
    if (pinnedPlaylistIds.has(activePlaylist.id)) {
      pinnedPlaylistIds.delete(activePlaylist.id);
    } else {
      pinnedPlaylistIds.add(activePlaylist.id);
    }
    savePinnedPlaylists();
  });

  playlistPlayBtn.addEventListener('click', () => {
    if (!activePlaylist) return;
    navigator.vibrate?.(12);
    if (activePlaylist.isAlbum) {
      sendCommand('playAlbum', { album: activePlaylist.name, shuffle: false });
    } else {
      sendCommand('playPlaylist', { playlistId: activePlaylist.id });
    }
  });

  playlistShuffleBtn.addEventListener('click', () => {
    if (!activePlaylist) return;
    navigator.vibrate?.(12);
    if (activePlaylist.isAlbum) {
      sendCommand('playAlbum', { album: activePlaylist.name, shuffle: true });
    } else {
      sendCommand('setShuffle', { shuffle: true });
      sendCommand('playPlaylist', { playlistId: activePlaylist.id });
    }
  });

  // Search input with sub-30ms debounce
  let searchDebounce = null;
  librarySearchInput.addEventListener('input', (e) => {
    const q = e.target.value;
    searchClearBtn.classList.toggle('hidden', !q);
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      renderPlaylists(q);
    }, 30);
  });

  searchClearBtn.addEventListener('click', () => {
    librarySearchInput.value = '';
    searchClearBtn.classList.add('hidden');
    renderPlaylists('');
    librarySearchInput.focus();
  });

  // --- Audio Output & AirPlay Switcher ---
  let cachedOutputs = null;
  let outputSwitchInFlight = false;
  let outputToastTimer = null;

  function showOutputToast(msg) {
    if (!queueToast) return;
    queueToast.textContent = msg;
    queueToast.classList.add('show');
    clearTimeout(outputToastTimer);
    outputToastTimer = setTimeout(() => queueToast.classList.remove('show'), 2200);
  }

  function formatTransportLabel(transport) {
    switch (transport) {
      case 'built-in': return 'Mac Built-in';
      case 'bluetooth': return 'Bluetooth';
      case 'usb': return 'USB Audio';
      case 'hdmi': return 'HDMI / Display';
      case 'airplay': return 'AirPlay';
      case 'virtual': return 'Virtual Audio';
      default: return 'Audio Device';
    }
  }

  function getDeviceIcon(kindOrTransport) {
    switch (kindOrTransport) {
      case 'bluetooth': return '🎧';
      case 'usb': return '🎛️';
      case 'hdmi': return '🖥️';
      case 'TV': return '📺';
      case 'HomePod': return '🔊';
      case 'airplay': return '📡';
      case 'virtual': return '🔀';
      default: return '💻';
    }
  }

  function updateOutputTrigger(data) {
    if (!data || !activeOutputLabel || !outputPickerBtn) return;
    const hasAirPlay = Array.isArray(data.airplay) && data.airplay.some(d => d.selected && d.kind !== 'computer');
    activeOutputLabel.textContent = data.activeOutputName || 'Mac Speakers';
    outputPickerBtn.classList.toggle('is-airplay', hasAirPlay);
  }

  function renderOutputList(data) {
    if (!outputList) return;
    const sysDevices = Array.isArray(data?.system) ? data.system : [];
    const airplayDevices = Array.isArray(data?.airplay) ? data.airplay.filter(d => d.kind !== 'computer') : [];
    const hasExternalAirPlay = airplayDevices.some(d => d.selected);

    outputList.innerHTML = '';

    if (sysDevices.length === 0 && airplayDevices.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'output-empty';
      empty.textContent = 'No audio output devices found on Mac.';
      outputList.appendChild(empty);
      return;
    }

    if (sysDevices.length > 0) {
      const label = document.createElement('div');
      label.className = 'output-group-label';
      label.textContent = 'Mac Outputs';
      outputList.appendChild(label);

      sysDevices.forEach((dev) => {
        const isActive = Boolean(dev.selected && !hasExternalAirPlay);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `output-item${isActive ? ' selected' : ''}`;
        btn.disabled = outputSwitchInFlight;

        const sub = dev.selected && hasExternalAirPlay
          ? `${formatTransportLabel(dev.transport)} · AirPlay active`
          : formatTransportLabel(dev.transport);

        btn.innerHTML = `
          <div class="output-item-left">
            <span class="output-item-icon">${getDeviceIcon(dev.transport)}</span>
            <div class="output-item-text">
              <span class="output-item-name"></span>
              <span class="output-item-sub"></span>
            </div>
          </div>
          <span class="output-item-check">${isActive ? '✓' : ''}</span>
        `;
        btn.querySelector('.output-item-name').textContent = isActive ? `${dev.name} (Active)` : dev.name;
        btn.querySelector('.output-item-sub').textContent = sub;

        btn.addEventListener('click', () => handleOutputSelect({ type: 'system', uid: dev.uid, label: dev.name }));
        outputList.appendChild(btn);
      });
    }

    if (airplayDevices.length > 0) {
      const label = document.createElement('div');
      label.className = 'output-group-label';
      label.textContent = 'AirPlay';
      outputList.appendChild(label);

      airplayDevices.forEach((dev) => {
        const isSelected = Boolean(dev.selected);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `output-item${isSelected ? ' selected' : ''}`;
        btn.disabled = outputSwitchInFlight;

        btn.innerHTML = `
          <div class="output-item-left">
            <span class="output-item-icon">${getDeviceIcon(dev.kind || 'airplay')}</span>
            <div class="output-item-text">
              <span class="output-item-name"></span>
              <span class="output-item-sub"></span>
            </div>
          </div>
          <span class="output-item-check">${isSelected ? '✓' : ''}</span>
        `;
        btn.querySelector('.output-item-name').textContent = isSelected ? `${dev.name} (Active)` : dev.name;
        btn.querySelector('.output-item-sub').textContent = dev.active ? 'AirPlay · Streaming' : (dev.kind || 'AirPlay');

        btn.addEventListener('click', () => handleOutputSelect({
          type: 'airplay',
          name: dev.name,
          selected: !isSelected,
          label: dev.name
        }));
        outputList.appendChild(btn);
      });
    }
  }

  async function fetchOutputs({ render = false } = {}) {
    if (render && outputRefreshBtn) outputRefreshBtn.classList.add('spinning');
    try {
      const res = await fetch('/api/outputs');
      if (!res.ok) throw new Error('Failed to load outputs');
      cachedOutputs = await res.json();
      updateOutputTrigger(cachedOutputs);
      if (render) renderOutputList(cachedOutputs);
    } catch {
      if (render && outputList) {
        outputList.innerHTML = '<div class="output-empty">Could not load Mac audio outputs.</div>';
      }
    } finally {
      if (render && outputRefreshBtn) outputRefreshBtn.classList.remove('spinning');
    }
  }

  async function handleOutputSelect(payload) {
    if (outputSwitchInFlight) return;
    outputSwitchInFlight = true;
    navigator.vibrate?.(10);
    if (cachedOutputs) renderOutputList(cachedOutputs);

    try {
      const res = await fetch('/api/outputs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Switch failed');
      }
      cachedOutputs = json.outputs;
      updateOutputTrigger(cachedOutputs);
      const verb = payload.type === 'airplay' && payload.selected === false ? 'Disconnected' : 'Output:';
      showOutputToast(`${verb} ${payload.label}`);
    } catch (err) {
      showOutputToast(err.message || 'Output switch failed');
    } finally {
      outputSwitchInFlight = false;
      if (cachedOutputs) renderOutputList(cachedOutputs);
    }
  }

  function openOutputSheet() {
    outputSheetBackdrop?.classList.add('open');
    outputSheet?.classList.add('open');
    outputSheet?.setAttribute('aria-hidden', 'false');
    if (cachedOutputs) renderOutputList(cachedOutputs);
    fetchOutputs({ render: true });
  }

  function closeOutputSheet() {
    outputSheetBackdrop?.classList.remove('open');
    outputSheet?.classList.remove('open');
    outputSheet?.setAttribute('aria-hidden', 'true');
  }

  outputPickerBtn?.addEventListener('click', openOutputSheet);
  outputRefreshBtn?.addEventListener('click', () => fetchOutputs({ render: true }));
  outputSheetBackdrop?.addEventListener('click', closeOutputSheet);
  outputSheetClose?.addEventListener('click', closeOutputSheet);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && outputSheet?.classList.contains('open')) closeOutputSheet();
  });

  // Initialize
  Hero.register('np', nowPlayingView);
  Hero.register('detail', playlistDetailView);
  Hero.watch(albumArt, 'np');
  Hero.watch(detailCoverImage, 'detail');
  document.documentElement.dataset.baseView = activeTab;
  syncHeroTheme();
  setSliderFill(progressBar);
  setSliderFill(volumeSlider);
  connectWebSocket();
  fetchOutputs();
  setTimeout(() => {
    if (cachedPlaylists.length === 0) loadLibraryData();
  }, 450);
})();
