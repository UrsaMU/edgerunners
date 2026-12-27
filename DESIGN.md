# DESIGN.md — Edgerunners Visual & Architectural Design System

This document captures the visual identity, layout system, and frontend-to-UrsaMU wiring of **Edgerunners**, so an LLM or developer can understand, extend, or replicate the exact look and feel in new UrsaMU projects.

---

## 1. Visual Identity & Theme Tokens

Defined in `public/styles/edgerunners.css`:

```css
:root {
  color-scheme: dark;
  --bg:  #05040a;   /* Deep night-city void */
  --y:   #fcee0a;   /* Cyberpunk electric yellow (primary CTA / active state) */
  --c:   #00f0ff;   /* HUD cyan (borders, labels, links, telemetry) */
  --p:   #ff2a6d;   /* Neon crimson/pink (alerts, destructive actions, unread) */
  --v:   #c39bff;   /* Violet (EMP / secondary meters) */
  --g:   #5dff9a;   /* Terminal green (HP / online uplink) */
  --ink: #d9e6f2;   /* Primary body text */
  --mut: #a3b5c6;   /* Muted metadata */
  --hd:  'Chakra Petch', system-ui, sans-serif;
  --mono:'JetBrains Mono', ui-monospace, monospace;
}
```

### Typography
- **Display / Section Titles:** `'Cyber Grotesk'` (embedded `@font-face` woff2 in `edgerunners.css`) and `'Chakra Petch'` uppercase with tight line-height (`1.02`) and wide tracking (`0.08em–0.18em`).
- **UI / Terminal / Telemetry:** `'JetBrains Mono'`, `12px–14px` for HUD panels, stats, and room output.

### Signature Geometric Motifs
- **Chamfered / Angled Corners:** Cards, buttons, and HUD panels use `clip-path: polygon(...)` with 8px–30px 45-degree corner cuts instead of rounded `border-radius`.
- **Primary `.btn` Mask:** Uses an inline SVG `mask` / `-webkit-mask` with notched corners and a trailing chevron bar.
- **HUD Panel (`.ed-hud-panel`):** Dark translucent backdrop (`rgba(5, 8, 18, 0.92)`), subtle `1px` cyan border (`rgba(0, 240, 255, 0.35)`), and a top-left yellow accent bar.
- **Overlays & WebGL Backdrop:**
  - `#gl` (Three.js animated Night City skyline + flying traffic lights via `public/js/edgerunners-gl.js`) with `#fallback` static image when WebGL is unavailable.
  - `.fx` scanline + vignette overlay (`pointer-events: none`) above the canvas.

---

## 2. Layout & Navigation Architecture

### Shell (`src/fe/shell.ts`)
- **Top Header Bar:** Brand title (`EDGERUNNERS`), numbered primary nav (`01 DATA POOL`, `02 PLAY`, `03 CHARACTERS`, `04 JACK OUT` / `JACK IN`), and user context pill (`[Avatar/Initials] HANDLE v` dropdown with Profile, Chargen, Cyberdeck, Messages, Staff Admin, Sign Out).
- **Admin Theme Injection (`src/fe/index.ts`):** `/admin` and `/admin/wiki` proxy `@ursamu/web`'s `adminStaticHandler` and inject `edgerunners-admin.css` + `edgerunners-admin.js` so the staff panel shares the exact same dark/cyan/yellow aesthetic, fonts, and user menu.

### Page Specifications (`src/fe/pages.ts` + `public/js/edgerunners-app.js`)
1. **Home (`/`):** Full-bleed hero over the Three.js skyline, GSAP boot/scramble reveal, primary CTA (`JACK IN` / `ENTER NIGHT CITY`).
2. **Data Pool (`/wiki`):** Cyberpunk MediaWiki-style knowledge base with configurable hub highlights (`/admin` Data Pool settings) and search.
3. **Play (`/play`):** Locked to `100vh` (`html.pl-view`) with 3-column parity:
   - **Left Rail:** Character mini-card (avatar, role/rank, HP/EMP bars, Eddies, `Full Sheet >`), Channels list (`room`, `chan`), and Messages preview.
   - **Center Output:** Room header, Uplink banner, scrollable ANSI/HTML output stream (chat bubbles with left/right alignment and full-height avatar rails), pinned multi-line input bar (`SAY` / `:` pose / `/` `+cmd` / `!` raw cmd) + keyboard hint chips (`ENTER SEND`, `SHIFT+ENTER NEW LINE`, `UP LAST`, etc.) that grow upward without scrolling the page.
   - **Right Rail:** Room name + `AR LIVE` + NC Time, `// HERE` occupants, `// EXITS`.
4. **Characters (`/characters` & `/characters/:handle`):**
   - Roster index and individual Runner Dossier (`NETWATCH // RUNNER DOSSIER`).
   - Portrait upload (single image per character, overwriting prior file in `public/assets/avatars/`) + URL setter.
   - Core Attributes grid, Cyberware tree (color-coded parent/subsystem hierarchy), Gear & Arsenal list with equip/stow/remove actions.
5. **Chargen (`/chargen`):**
   - Step 0: Generation Method Picker (`STREETRAT`, `EDGERUNNER`, `COMPLETE`) rendered as angled `.cg-method-card` tiles.
   - 6-Step Wizard (`01 // Bio & Lang`, `02 // Stats`, `03 // Skills`, `04 // Chrome`, `05 // Equipment`, `06 // BG & Lifepath`):
     - Status bar (`METHOD`, `ROLE`, `EB`, `HUM`) + `Submit for Approval` + `Restart`.
     - `Chrome` & `Equipment` catalogs scroll independently on desktop (`max-height: calc(100vh - 380px)`) and support per-stage reset (`Reset Chrome`, `Reset Gear`) with `eb` and `humanity` refunding.
     - `BG & Lifepath` features 8 story-formatted Cyberpunk RED lifepath cards (`Roll`, `+ Add` for enemies/events, `Roll All Lifepath`, `Clear`) alongside the 80-char minimum `+bg` editor.
6. **Cyberdeck (`/deck`), Messages (`/messages`), Jobs (`/jobs`):**
   - `/deck`: Program inventory, Stash, and installed Cyberdeck slots.
   - `/messages`: 2-pane threaded inbox/sent mail.
   - `/jobs`: Staff/player job tracker with threaded comments.

---

## 3. Mobile & CSP Design Rules

- **No Inline Styles on Dynamic HTML:** CSP (`style-src 'self'`) blocks `style="..."`. Every UI state must be driven by CSS classes in `edgerunners.css` / `edgerunners-play.css`.
- **Mobile-First Controls (`<= 640px`):**
  - Action buttons default to **full width** (`width: 100%` or `flex: 1 1 100%` / `flex: 1 1 auto` grow-ok).
  - Status bar metadata collapses into a **2x2 grid** (`METHOD`, `ROLE`, `EB`, `HUM`).
  - Role selection buttons form a **2-column grid** (`flex: 1 1 calc(50% - 4px)`).
  - `.ed-chip-row` stacks vertically (`flex-direction: column`) so item names, prices, HL, and action buttons never overflow `390px` viewports.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` disables all animations and transitions globally.

---

## 4. Extending This Pattern for a New Game

1. Keep the UrsaMU engine untouched; add your game's theme and custom pages as a single local plugin (`src/fe/index.ts`) registered in `mu()`.
2. Use `registerPluginRoute("/api/<game>", ...)` for custom REST workflows (kit spawning, avatar uploads, stage resets) and delegate standard MUSH/system APIs to `/api/v1/*`.
3. Reuse `public/styles/edgerunners.css` tokens (`--bg`, `--y`, `--c`, `--p`, `--hd`, `--mono`) and `shell.ts` to keep every page, including `/admin`, visually unified.
