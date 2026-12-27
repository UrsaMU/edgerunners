# AGENTS.md — Edgerunners (UrsaMU Reference Project)

This repository is a complete, production-style **UrsaMU** game server and custom Cyberpunk RED frontend. It is designed both as a runnable game and as a reference/template for AI coding agents and developers building on UrsaMU.

---

## 1. How UrsaMU Works

UrsaMU (`@ursamu/mush` + `@ursamu/core`) is a TypeScript/Deno MUSH engine with an embedded **Deno KV** object database (`dbojs`), a TinyMUX-compatible softcode evaluator, a plugin system, and multi-transport networking.

### Transports & Default Ports
- **4202** — WebSocket (`ws://localhost:4202/`) for real-time play, room/channel events, and admin live updates.
- **4203** — HTTP server (`http://localhost:4203/`) serving REST APIs (`/api/v1/*`, `/api/edgerunners/*`), plugin routes, static assets, and HTML pages.
- **4201** — Telnet sidecar (`src/telnet.ts`) forwarding telnet clients to the main engine.

### Core Engine Concepts
- **Database (`dbojs`):** Embedded Deno KV store for all MUSH objects (`player`, `room`, `exit`, `thing`). Objects store metadata in `.data` (e.g., `data.name`, `data.avatar`, `data.cpr`, `data.approved`) and transient state in `.state`.
- **Entry Point (`src/main.ts`):** Boots the engine via `mu(undefined, [edgerunnersFePlugin], { pluginsDir: "" })`, then re-applies `game.layout` from config.
  - **Important:** Always import `getConfig` from `@ursamu/mush`, **never** directly from `@ursamu/core` — importing a second core instance can return `undefined` for `game.layout` and wipe boot templates.
- **Plugin Routes (`registerPluginRoute`):** Plugins register HTTP prefix handlers (`(req, userId) => Response`). Longer prefixes win (`/api/edgerunners` before `/`, `/admin/wiki` before `/admin`).
- **Official Packages:** UrsaMU ships modular packages in `deno.json` (`@ursamu/cyberpunk`, `@ursamu/combat`, `@ursamu/vendor`, `@ursamu/jobs`, `@ursamu/mail`, `@ursamu/wiki`, `@ursamu/channels`, `@ursamu/web`, `@ursamu/notes`, `@ursamu/map`). Prefer extending/wiring official packages before inventing new ones.
- **Privilege & Flags:** `superuser` (3) -> `admin` (2) -> `wizard` (1) -> `player` (0). Use `isStaffObj()` / `isStaff()` / `isWizard()` rather than raw string checks where possible.

---

## 2. What `ursamu-dev` Is

`@lhi/ursamu-dev` is the official UrsaMU developer toolkit and AI coding skill designed to guide LLM agents and humans through UrsaMU conventions without breaking engine invariants.

### Installation & Activation
```bash
# Install the skill into your coding agent (Node 18+)
npx @lhi/ursamu-dev

# Optional: install Git pre-commit hooks that run ursamu-audit
ursamu-dev --install-hooks
```
Activate in supported agents with `/ursamu-dev`.

### The 6-Stage `ursamu-dev` Pipeline
**Design -> Generate -> Audit -> Refine -> Test -> Docs**
1. **Design:** Check official packages first (`list_official_packages` / `lookup_api`), define `PKG` / `CMD` / `DB` / `HOOKS` / `REST` / `INV`, and confirm before coding.
2. **Generate:** Use `ursamu-scaffold` (or MCP `scaffold_plugin` with `dry_run: true` first) to generate plugin/command boilerplate rather than hand-writing `index.ts` / `commands.ts`.
3. **Audit:** Run `ursamu-audit` (or `audit_scan` / `audit_fix`) to catch engine violations (bare imports, unstripped MUSH substitutions, missing locks/help, line-width violations).
4. **Refine:** Fix all audit warnings and edge cases.
5. **Test:** Write mirrored Deno tests in `tests/` with prefixed DB IDs and `await DBO.close()` at the end.
6. **Docs:** Keep `README.md`, help files, `AGENTS.md`, and `DESIGN.md` in sync with source.

### CLI & MCP Tools
| Tool / Command | Purpose |
|---|---|
| `ursamu-dev` | Installs the `/ursamu-dev` skill for Claude Code, Codex, OpenCode, Gemini, etc. |
| `ursamu-scaffold` | Generates UrsaMU plugin boilerplate (`index.ts`, `commands.ts`, `help/`, `tests/`). |
| `ursamu-audit` | Static analysis (`--watch`, `--fix`) catching UrsaMU anti-patterns before runtime. |
| `ursamu-docs` | Generates documentation from plugin source. |
| MCP tools | `project_info`, `list_official_packages`, `lookup_api`, `scaffold_plugin`, `audit_scan`, `audit_explain`, `audit_fix`, `project_scan` |

---

## 3. Repository Layout

```
edgerunners/
├── AGENTS.md                 # Agent instructions, UrsaMU + ursamu-dev guide (this file)
├── DESIGN.md                 # Visual design system, tokens, page specs, FE/BE wiring
├── CLAUDE.md / GEMINI.md     # UrsaMU server quick-reference
├── deno.json                 # Tasks, import map (local ../ursamu/* or JSR)
├── config/
│   ├── config.sample.json    # Copy to config/config.json on first setup
│   └── config.json           # Runtime server & game config (gitignored)
├── src/
│   ├── main.ts               # Boots mu() with edgerunnersFePlugin
│   ├── telnet.ts             # Optional telnet sidecar (port 4201)
│   └── fe/
│       ├── index.ts          # Registers static routes, /api/edgerunners, /admin theme, FE pages
│       ├── api.ts            # Custom REST endpoints (/api/edgerunners/*)
│       ├── auth.ts           # JWT / cookie (ed_token) resolution + staff/sheet/deck checks
│       ├── shell.ts          # HTML shell, nav, user menu, cache-busted CSS/JS tags
│       ├── pages.ts          # SSR shells for /, /play, /chargen, /deck, /wiki, /characters, /messages, /jobs
│       └── static.ts         # Serves public/ assets
├── public/
│   ├── styles/               # edgerunners.css, edgerunners-play.css, edgerunners-admin.css
│   ├── js/                   # edgerunners-app.js, edgerunners-play.js, edgerunners-gl.js, edgerunners-admin.js, edgerunners-ui.js
│   ├── vendor/               # GSAP, Three.js, etc.
│   └── assets/               # SVGs, background art, uploaded character avatars
├── scripts/                  # run.sh, daemon.sh, restart.sh, status.sh, stop.sh
└── wiki/                     # Markdown/wiki content & data pool settings
```

---

## 4. Critical Engineering Rules & Gotchas

1. **Strict CSP (`style-src 'self'`):**
   The HTTP server enforces a Content Security Policy that **blocks inline `style="..."` attributes** on dynamically injected HTML. Always put layout, colors, spacing, and sizing in `public/styles/*.css` classes rather than inline `style="..."` in `edgerunners-app.js`.
2. **Cache-Busting Asset Versions:**
   When editing `public/js/edgerunners-app.js` or `public/styles/edgerunners-play.css`, bump the `?v=<N>` query parameter in `src/fe/shell.ts` so browsers load the new bundle immediately.
3. **Single Request Body Parse in `src/fe/api.ts`:**
   `edgerunnersApiHandler` reads `body = await req.json()` **once** near line 457 for all `POST` requests (after `multipart/form-data` routes). Never call `await req.json()` or `await req.text()` again inside individual route branches — read from `body` directly or it will throw `TypeError: Body already consumed`.
4. **Do Not Edit Linked Engine Packages Unnecessarily:**
   When `deno.json` points to `../ursamu/packages/*` (or JSR), treat the engine as read-only and place game-specific overrides/endpoints in `src/fe/api.ts` and `src/plugins/`.
5. **Dual-Storage Chargen Sync:**
   `@ursamu/cyberpunk` stores `humanityLoss` and `chargenStage`, while the Edgerunners FE also displays `humanity.current` / `humanity.max` and starting kits (`ROLE_KITS` in `src/fe/api.ts`). Keep `humanityLoss`, `hl`, `humanity`, and `eurodollars` in sync on chrome/gear/reset operations.

---

## 5. Development & Verification Commands

```bash
# Typecheck server files
deno check src/main.ts src/fe/api.ts src/fe/shell.ts src/fe/pages.ts

# Syntax-check client JS
node --check public/js/edgerunners-app.js

# Lint & test
deno lint
deno task test

# Start / Restart / Check background server
deno task daemon
deno task restart
deno task status
```

After any FE or backend edit:
1. Run `node --check` on edited JS and `deno check` on edited TS.
2. Run `deno task restart`.
3. Verify affected routes/assets return HTTP `200` (or expected JSON) against `http://localhost:4203/`.
