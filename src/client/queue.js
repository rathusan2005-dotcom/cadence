/**
 * 🎵 Cadence — Queue view, track action sheet, drag-reorder & swipe-to-delete.
 * Exposes window.CadenceQueue; wired up from app.js.
 */
(() => {
  const queueList = document.getElementById('queueList');
  const queueCount = document.getElementById('queueCount');
  const queueClearBtn = document.getElementById('queueClearBtn');
  const upcomingList = document.getElementById('upcomingList');
  const upcomingSection = document.getElementById('upcomingSection');
  const heroArt = document.getElementById('queueHeroArt');
  const heroTitle = document.getElementById('queueHeroTitle');
  const heroArtist = document.getElementById('queueHeroArtist');
  const heroProgressFill = document.getElementById('queueHeroProgressFill');
  const tabBadge = document.getElementById('queueTabBadge');
  const sheet = document.getElementById('trackSheet');
  const sheetBackdrop = document.getElementById('trackSheetBackdrop');
  const sheetArt = document.getElementById('trackSheetArt');
  const sheetTitle = document.getElementById('trackSheetTitle');
  const toast = document.getElementById('queueToast');

  let items = [];
  let heroTrackId = null;
  let lastUpcomingTrackId = undefined;
  let sheetTrack = null;
  let toastTimer = null;
  let dragging = false;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (sec) => {
    sec = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  };

  async function api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    return res.json();
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  }

  // ---------- Track action sheet ----------
  function toTrackPayload(t) {
    return { id: t.id, name: t.name, artist: t.artist, album: t.album, duration: t.duration };
  }

  function openTrackMenu(track) {
    sheetTrack = toTrackPayload(track);
    sheetTitle.textContent = `${track.name}${track.artist ? ' — ' + track.artist : ''}`;
    if (sheetArt) {
      sheetArt.src = track.id ? `/api/artwork?id=${encodeURIComponent(track.id)}` : '/api/artwork';
    }
    sheet.classList.add('open');
    sheetBackdrop.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    navigator.vibrate?.(10);
  }

  function closeTrackMenu() {
    sheet.classList.remove('open');
    sheetBackdrop.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
  }

  async function queueAction(kind) {
    const track = sheetTrack;
    closeTrackMenu();
    if (!track) return;
    try {
      const res = await api('POST', `/api/queue/${kind}`, { track });
      showToast(res.success ? (kind === 'next' ? 'Playing next' : 'Added to queue') : (res.error || 'Failed'));
    } catch {
      showToast('Could not reach host');
    }
  }

  document.getElementById('sheetPlayNext').addEventListener('click', () => queueAction('next'));
  document.getElementById('sheetPlayLater').addEventListener('click', () => queueAction('later'));
  document.getElementById('sheetCancel').addEventListener('click', closeTrackMenu);
  sheetBackdrop.addEventListener('click', closeTrackMenu);

  // ---------- Queue rendering ----------
  function renderQueue() {
    queueCount.textContent = items.length ? String(items.length) : '';
    queueClearBtn.classList.toggle('hidden', items.length === 0);
    if (items.length) {
      tabBadge.textContent = items.length > 99 ? '99+' : String(items.length);
      tabBadge.classList.remove('hidden');
    } else {
      tabBadge.classList.add('hidden');
    }

    if (dragging) return; // don't clobber an in-flight drag; re-render on drop

    if (items.length === 0) {
      queueList.innerHTML = '<div class="queue-empty">Nothing queued.<br>Tap <b>•••</b> on any song to play it next or later.</div>';
      return;
    }

    queueList.innerHTML = '';
    items.forEach(item => queueList.appendChild(buildQueueRow(item)));
  }

  function buildQueueRow(item) {
    const row = document.createElement('div');
    row.className = 'queue-row';
    row.dataset.qid = item.qid;
    row.innerHTML = `
      <div class="queue-delete-bg" aria-hidden="true">Remove</div>
      <div class="queue-row-fg">
        <div class="track-thumb"><img src="/api/artwork?id=${esc(item.id)}" alt="" loading="lazy"></div>
        <div class="track-info">
          <div class="track-name">${esc(item.name)}</div>
          <div class="track-by">${esc(item.artist || 'Unknown')}</div>
        </div>
        <div class="track-duration">${fmt(item.duration)}</div>
        <button class="queue-handle" aria-label="Reorder ${esc(item.name)}"><svg class="icon-stroke" viewBox="0 0 24 24"><path d="M4.5 7.5h15M4.5 12h15M4.5 16.5h15" stroke-width="2" stroke-linecap="round"/></svg></button>
      </div>`;
    attachSwipe(row);
    attachDrag(row);
    return row;
  }

  // ---------- Swipe to delete ----------
  function attachSwipe(row) {
    const fg = row.querySelector('.queue-row-fg');
    let startX = 0, startY = 0, dx = 0, active = false, decided = false;

    fg.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.queue-handle')) return;
      active = true; decided = false; dx = 0;
      startX = e.clientX; startY = e.clientY;
    });
    fg.addEventListener('pointermove', (e) => {
      if (!active) return;
      const mx = e.clientX - startX, my = e.clientY - startY;
      if (!decided) {
        if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
        decided = true;
        if (Math.abs(my) > Math.abs(mx)) { active = false; return; } // vertical = scroll
        fg.setPointerCapture(e.pointerId);
      }
      dx = Math.min(0, mx);
      fg.style.transition = 'none';
      fg.style.transform = `translateX(${dx}px)`;
    });
    const end = () => {
      if (!active) return;
      active = false;
      fg.style.transition = '';
      if (dx < -96) {
        fg.style.transform = 'translateX(-110%)';
        row.classList.add('removing');
        navigator.vibrate?.(15);
        setTimeout(() => api('DELETE', `/api/queue/${encodeURIComponent(row.dataset.qid)}`).catch(() => showToast('Remove failed')), 160);
      } else {
        fg.style.transform = '';
      }
    };
    fg.addEventListener('pointerup', end);
    fg.addEventListener('pointercancel', end);
  }

  // ---------- Drag to reorder ----------
  function attachDrag(row) {
    const handle = row.querySelector('.queue-handle');
    let startY = 0, startIndex = 0;

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      dragging = true;
      startY = e.clientY;
      startIndex = [...queueList.children].indexOf(row);
      row.classList.add('dragging');
      navigator.vibrate?.(10);
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging || !row.classList.contains('dragging')) return;
      const siblings = [...queueList.children];
      const dy = e.clientY - startY;
      row.style.transform = `translateY(${dy}px)`;

      // Swap with neighbour once the dragged row's centre crosses its midpoint
      const rect = row.getBoundingClientRect();
      const centre = rect.top + rect.height / 2;
      const idx = siblings.indexOf(row);
      const prev = siblings[idx - 1], next = siblings[idx + 1];
      if (prev) {
        const r = prev.getBoundingClientRect();
        if (centre < r.top + r.height / 2) {
          queueList.insertBefore(row, prev);
          startY -= r.height; row.style.transform = `translateY(${e.clientY - startY}px)`;
          return;
        }
      }
      if (next) {
        const r = next.getBoundingClientRect();
        if (centre > r.top + r.height / 2) {
          queueList.insertBefore(next, row);
          startY += r.height; row.style.transform = `translateY(${e.clientY - startY}px)`;
        }
      }
    });

    const drop = () => {
      if (!row.classList.contains('dragging')) return;
      row.classList.remove('dragging');
      row.style.transform = '';
      const newIndex = [...queueList.children].indexOf(row);
      dragging = false;
      if (newIndex !== startIndex) {
        api('PUT', '/api/queue/reorder', { qid: row.dataset.qid, toIndex: newIndex })
          .catch(() => showToast('Reorder failed'));
      }
      renderQueue(); // reconcile with host truth
    };
    handle.addEventListener('pointerup', drop);
    handle.addEventListener('pointercancel', drop);
  }

  queueClearBtn.addEventListener('click', () => {
    api('DELETE', '/api/queue').catch(() => showToast('Clear failed'));
  });

  // ---------- Upcoming from playlist (read-only) ----------
  async function refreshUpcoming() {
    try {
      const tracks = await fetch('/api/upcoming?limit=10').then(r => r.json());
      upcomingSection.classList.toggle('hidden', !tracks.length);
      upcomingList.innerHTML = '';
      tracks.forEach(t => {
        const row = document.createElement('div');
        row.className = 'track-row';
        row.innerHTML = `
          <div class="track-thumb"><img src="/api/artwork?id=${esc(t.id)}" alt="" loading="lazy"></div>
          <div class="track-info">
            <div class="track-name">${esc(t.name)}</div>
            <div class="track-by">${esc(t.artist || 'Unknown')}</div>
          </div>
          <div class="track-duration">${fmt(t.duration)}</div>`;
        upcomingList.appendChild(row);
      });
    } catch {
      upcomingSection.classList.add('hidden');
    }
  }

  // ---------- Hooks used by app.js ----------
  function onState(data) {
    const track = data?.track;
    const id = track?.id || null;
    if (id !== heroTrackId) {
      heroTrackId = id;
      heroTitle.textContent = track ? track.name : 'Not Playing';
      heroArtist.textContent = track ? track.artist : '';
      heroArt.src = id ? `/api/artwork?id=${encodeURIComponent(id)}` : '/api/artwork';
    }
    if (heroProgressFill) {
      const dur = Number(track?.duration) || 0;
      const pos = Number(data?.position) || 0;
      const pct = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : 0;
      heroProgressFill.style.width = `${pct.toFixed(1)}%`;
    }
    // Upcoming depends on current track; refresh when it changes
    if (id !== lastUpcomingTrackId) {
      lastUpcomingTrackId = id;
      if (document.getElementById('queueView')?.classList.contains('hidden') === false) refreshUpcoming();
    }
  }

  window.CadenceQueue = {
    setQueue(next) { items = Array.isArray(next) ? next : []; renderQueue(); },
    onState,
    refreshUpcoming,
    openTrackMenu
  };

  renderQueue();
})();
