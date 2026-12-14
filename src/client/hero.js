/**
 * 🎨 Cadence — Hero Engine (Milestone 7)
 * Full-bleed artwork heroes: samples the art's own colour for the page background,
 * picks black/white text by WCAG contrast, builds 2×2 playlist mosaics, and drives
 * the title marquee. Pure client-side, zero audio, zero extra requests.
 */
(() => {
  const root = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const NEUTRAL = { r: 28, g: 28, b: 30 };
  const DEFAULT_THEME_COLOR = '#0a0a0c';

  const themes = {}; // key -> { rgb, fg, inv }
  let activeKey = null;

  // ── Colour engine ──────────────────────────────────────────────────────────
  function channelToLinear(c) {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance({ r, g, b }) {
    return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
  }

  /** Pure black or white — whichever has the higher WCAG contrast ratio against the background. */
  function pickTextColor(rgb) {
    const L = relativeLuminance(rgb);
    const contrastWhite = 1.05 / (L + 0.05);
    const contrastBlack = (L + 0.05) / 0.05;
    return contrastBlack > contrastWhite
      ? { fg: '#000000', inv: '#ffffff' }
      : { fg: '#ffffff', inv: '#000000' };
  }

  const toCss = ({ r, g, b }) => `rgb(${r}, ${g}, ${b})`;

  /**
   * Average colour of the edge the hero melts into (bottom edge in portrait,
   * right edge in landscape) so the page background continues the art seamlessly.
   */
  function sampleEdgeColor(img, edge = 'bottom') {
    try {
      const size = 32;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, size, size);

      let x = 0, y = 0, w = size, h = size;
      if (edge === 'right') {
        x = Math.floor(size * 0.68);
        w = Math.max(1, Math.floor(size * 0.98) - x);
        y = Math.floor(size * 0.08);
        h = Math.max(1, Math.floor(size * 0.92) - y);
      } else {
        y = Math.floor(size * 0.62);
        h = Math.max(1, Math.floor(size * 0.96) - y);
      }

      const { data } = ctx.getImageData(x, y, w, h);
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
      }
      if (!n) return null;
      return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
    } catch (err) {
      return null; // tainted / undecodable (e.g. SVG without intrinsic size)
    }
  }

  function sampleBottomColor(img) {
    return sampleEdgeColor(img, 'bottom');
  }

  const landscapeMq = window.matchMedia('(orientation: landscape) and (min-width: 560px)');
  const watchedImgs = {}; // key -> HTMLImageElement
  const scopedTargets = {}; // key -> HTMLElement (keeps np + detail independently themed mid-swipe)

  function applyVars(el, theme) {
    if (!el) return;
    const t = theme || { rgb: NEUTRAL, ...pickTextColor(NEUTRAL) };
    el.style.setProperty('--hero-bg', toCss(t.rgb));
    el.style.setProperty('--hero-fg', t.fg);
    el.style.setProperty('--hero-fg-inv', t.inv);
  }

  // ── Theme application ──────────────────────────────────────────────────────
  function applyToRoot(theme) {
    const t = theme || { rgb: NEUTRAL, ...pickTextColor(NEUTRAL) };
    applyVars(root, t);
    themeMeta?.setAttribute('content', toCss(t.rgb));
  }

  function register(key, el) {
    scopedTargets[key] = el;
    if (themes[key]) applyVars(el, themes[key]);
  }

  function setTheme(key, rgb) {
    const color = rgb || NEUTRAL;
    themes[key] = { rgb: color, ...pickTextColor(color) };
    applyVars(scopedTargets[key], themes[key]);
    if (key === activeKey) applyToRoot(themes[key]);
  }

  function resetTheme(key) {
    setTheme(key, NEUTRAL);
  }

  /** Switch which hero view owns the page chrome. Pass null for non-hero views (library, queue). */
  function setView(viewName, themeKey) {
    root.dataset.view = viewName;
    activeKey = themeKey || null;
    root.classList.toggle('hero-mode', Boolean(themeKey));
    if (themeKey) {
      applyToRoot(themes[themeKey]);
    } else {
      themeMeta?.setAttribute('content', DEFAULT_THEME_COLOR);
    }
  }

  function edgeForKey(key) {
    return key === 'np' && landscapeMq.matches ? 'right' : 'bottom';
  }

  /** Re-theme whenever this <img> finishes loading, and replay the art entrance animation. */
  function watch(img, key) {
    watchedImgs[key] = img;
    const onLoad = () => {
      setTheme(key, sampleEdgeColor(img, edgeForKey(key)));
      img.classList.remove('art-swap');
      void img.offsetWidth; // restart animation
      img.classList.add('art-swap');
    };
    img.addEventListener('load', onLoad);
    if (img.complete && img.naturalWidth > 0) onLoad();
  }

  const onOrientationChange = () => {
    const npImg = watchedImgs.np;
    if (npImg && npImg.complete && npImg.naturalWidth > 0) {
      setTheme('np', sampleEdgeColor(npImg, edgeForKey('np')));
    }
  };
  if (landscapeMq.addEventListener) landscapeMq.addEventListener('change', onOrientationChange);
  else if (landscapeMq.addListener) landscapeMq.addListener(onOrientationChange);

  // ── 2×2 mosaic fallback ────────────────────────────────────────────────────
  function loadImage(src) {
    return new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
  }

  function drawCover(ctx, im, x, y, w, h) {
    const s = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const sw = w / s, sh = h / s;
    ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }

  /**
   * Compose up to 4 track covers into a square mosaic. Resolves to a blob URL (caller revokes),
   * or null when there is nothing to draw.
   */
  async function buildMosaic(trackIds) {
    const ids = trackIds.slice(0, 4);
    if (!ids.length) return null;
    const imgs = (await Promise.all(ids.map((id) => loadImage(`/api/artwork?id=${encodeURIComponent(id)}`))))
      .filter(Boolean);
    if (!imgs.length) return null;

    const SIZE = 800, HALF = SIZE / 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');

    if (imgs.length === 1) {
      drawCover(ctx, imgs[0], 0, 0, SIZE, SIZE);
    } else {
      // 2 → checker (a b / b a), 3 → (a b / c a), 4 → straight 2×2
      const [a, b, c, d] = imgs.length === 2
        ? [imgs[0], imgs[1], imgs[1], imgs[0]]
        : imgs.length === 3 ? [imgs[0], imgs[1], imgs[2], imgs[0]] : imgs;
      drawCover(ctx, a, 0, 0, HALF, HALF);
      drawCover(ctx, b, HALF, 0, HALF, HALF);
      drawCover(ctx, c, 0, HALF, HALF, HALF);
      drawCover(ctx, d, HALF, HALF, HALF, HALF);
    }

    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null), 'image/jpeg', 0.9);
    });
  }

  // ── Title marquee ──────────────────────────────────────────────────────────
  const marqueeEls = new Set();

  /** Set text on a single-line element; scrolls seamlessly when it overflows. No-op if unchanged. */
  function setMarquee(el, text, force = false) {
    const value = text || '';
    if (!force && el.dataset.text === value) return;
    marqueeEls.add(el);
    el.dataset.text = value;
    el.classList.remove('is-marquee');
    el.textContent = '';

    const track = document.createElement('span');
    track.className = 'marquee-track';
    const first = document.createElement('span');
    first.textContent = value;
    track.appendChild(first);
    el.appendChild(track);

    requestAnimationFrame(() => {
      if (el.dataset.text !== value) return;
      const overflow = first.offsetWidth - el.clientWidth;
      if (overflow > 2 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const GAP = 48;
        const second = document.createElement('span');
        second.textContent = value;
        second.setAttribute('aria-hidden', 'true');
        track.appendChild(second);
        const dist = first.offsetWidth + GAP;
        el.style.setProperty('--marquee-dist', `${dist}px`);
        el.style.setProperty('--marquee-time', `${Math.max(8, dist / 32)}s`);
        el.classList.add('is-marquee');
      }
    });
  }

  let resizeRaf = 0;
  window.addEventListener('resize', () => {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      marqueeEls.forEach((el) => {
        if (el.isConnected && el.dataset.text !== undefined) {
          setMarquee(el, el.dataset.text, true);
        }
      });
    });
  });

  window.CadenceHero = {
    pickTextColor,
    sampleEdgeColor,
    sampleBottomColor,
    register,
    setTheme,
    resetTheme,
    setView,
    watch,
    buildMosaic,
    setMarquee
  };
})();
