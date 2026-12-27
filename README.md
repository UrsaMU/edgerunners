# Edgerunners — UrsaMU Reference Game

A Cyberpunk RED MU* server and custom cyberpunk web frontend built on the [UrsaMU](https://github.com/ursamu/ursamu) engine (`jsr:@ursamu/*`).

## Documentation for Developers & AI Agents

- **[AGENTS.md](AGENTS.md)** — How UrsaMU works, how `@lhi/ursamu-dev` works, repo layout, engineering gotchas (CSP, cache-busting, single-read `req.json()`), and verification commands.
- **[DESIGN.md](DESIGN.md)** — Color/typography tokens, angled HUD geometry, Three.js backdrop, page specs, mobile/CSP rules, and how to replicate this design for a new UrsaMU game.
- **[CLAUDE.md](CLAUDE.md) / [GEMINI.md](GEMINI.md)** — UrsaMU server quick-reference.

## Architecture & Ports

- **Main Server** (`src/main.ts`) — Boots `mu()` with `edgerunnersFePlugin` and official `@ursamu/*` plugins.
- **Telnet Sidecar** (`src/telnet.ts`) — Classic MU* connections.

| Protocol | Default Port |
|---|---|
| Telnet | `4201` |
| WebSocket | `4202` |
| HTTP / Web FE / REST API | `4203` |

### Web Frontend Routes
- `/` — Animated Night City landing page
- `/wiki` — Data Pool knowledge base (with `/admin` Data Pool settings)
- `/play` — 3-rail real-time WebSocket play terminal
- `/chargen` — 6-step Cyberpunk RED character generator + Lifepath tool
- `/characters` & `/characters/:handle` — Runner roster, dossiers, portrait upload, gear/chrome
- `/deck` — Netrunner cyberdeck, program inventory, and stash
- `/messages` — 2-pane threaded mail
- `/jobs` — Staff/player job tracker
- `/admin` — Cyberpunk-themed UrsaMU staff panel

## Getting Started

```bash
# 1. Configure server settings
cp config/config.sample.json config/config.json
cp .env.example .env

# 2. Start the server (or run in background with deno task daemon)
deno task start
```

## Verification

```bash
deno check src/main.ts src/fe/api.ts src/fe/shell.ts src/fe/pages.ts
node --check public/js/edgerunners-app.js
deno lint
deno task test
```

## License

MIT
