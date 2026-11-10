# 🎨 Cadence — Design System & Visual Specification

> **Theme**: Apple Liquid Glass — ultra-modern frosted glassmorphism, dynamic ambient aura gradients derived from album artwork, fluid spring micro-interactions, and iOS-native touch ergonomics.

---

## 🔮 1. Core Visual Principles
1. **Dynamic Ambient Aura**: The background is not static. It renders a subtle, blurred, flowing radial aura sampled from the currently playing album art's dominant colors.
2. **Liquid Glass Layers**: Frosted translucent surfaces (`backdrop-filter: blur(28px) -webkit-backdrop-filter: blur(28px)`) with delicate 0.5px white borders (`rgba(255, 255, 255, 0.12)`).
3. **Tactile Spring Micro-Interactions**: Buttons feel physically springy upon touch (`scale: 0.94` on active touch, 450ms spring release curve).

---

## 🎨 2. Design Tokens

### Surface & Glass Tokens
```css
--glass-bg: rgba(22, 22, 26, 0.68);
--glass-card: rgba(36, 36, 44, 0.55);
--glass-border: rgba(255, 255, 255, 0.12);
--glass-border-subtle: rgba(255, 255, 255, 0.06);
--glass-blur: blur(28px);
--glass-inner-shadow: inset 0 1px 1px 0 rgba(255, 255, 255, 0.15);
--surface-dark: #0a0a0c;
--accent-apple-red: #fa2d48;
--accent-apple-pink: #fc3c44;
```

### Typography Scale (System SF Pro)
- **Family**: `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", sans-serif`
- **Track Title (Hero)**: `22px / 1.25`, font-weight `700`, tracking `-0.02em`
- **Artist / Subtitle**: `16px / 1.35`, font-weight `500`, color `rgba(255, 255, 255, 0.72)`
- **Timestamps / Labels**: `12px / 1.2`, font-weight `600`, tabular numbers (`font-variant-numeric: tabular-nums`)
- **Nav Dock Labels**: `11px / 1.1`, font-weight `600`

### Motion & Spring Physics
- **Button Press**: `cubic-bezier(0.34, 1.56, 0.64, 1)` (duration `180ms`)
- **Sheet / Drawer Transition**: `cubic-bezier(0.16, 1, 0.3, 1)` (duration `480ms`)
- **Scrubber Glide**: Local requestAnimationFrame lerping (instant during drag, smoothed during playback)

---

## 📱 3. Mobile Ergonomics Guardrails
- **Minimum Hitboxes**: All interactive buttons have at least `44x44pt` hit areas (`min-height: 44px; min-width: 44px`).
- **Touch Hygiene**:
  - `-webkit-touch-callout: none;`
  - `-webkit-user-select: none; user-select: none;`
  - `-webkit-tap-highlight-color: transparent;`
- **Safe Area Insets**: Full support for iPhone dynamic island and home indicator bar (`env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`).
- **Horizontal Overflow Lock**: Strict `overflow-x: hidden` on viewport to prevent lateral bounce.

---

## 🧩 4. Key Component Blueprints
- **Artwork Container**: Rounded corners (`border-radius: 20px`), subtle drop shadow (`box-shadow: 0 16px 36px rgba(0,0,0,0.4)`), aspect ratio `1:1`.
- **Scrubber Bar**: Track height `4px`, expands to `8px` on touch, pill thumb (`14px` diameter).
- **Transport Bar**: Circular frosted buttons with contrasting iconography. Main Play/Pause button is elevated with subtle white glow.
- **Volume Slider**: Integrated speaker icons with instant haptic visual feedback.
- **Bottom Navigation Dock**: Floating glass pill docked at the bottom with active tab gliders.
