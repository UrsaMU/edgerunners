import { join } from "@std/path";
import type { IPlugin } from "@ursamu/mush";
import { registerPluginRoute } from "@ursamu/mush";
import { edgerunnersApiHandler } from "./api.ts";
import { resolveFeUser, safeNextUrl } from "./auth.ts";
import {
  renderAuthPage,
  renderCharacterSheetPage,
  renderChargenPage,
  renderDeckPage,
  renderHelpPage,
  renderHomePage,
  renderJobsPage,
  renderMessagesPage,
  renderPlayPage,
  renderRosterPage,
  renderWikiPage,
} from "./pages.ts";
import { servePublicAsset } from "./static.ts";
import { registerRollCommands } from "./rolls.ts";
import { ensureMenuSettingsLoaded } from "./menus.ts";
import { registerLookExtensions } from "./look.ts";

async function pageHandler(
  req: Request,
  userId: string | null,
): Promise<Response> {
  await ensureMenuSettingsLoaded();
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/logout") {
    return new Response(null, {
      status: 302,
      headers: {
        Location: "/",
        "Set-Cookie": "ed_token=; Path=/; Max-Age=0; SameSite=Lax",
      },
    });
  }

  const user = await resolveFeUser(req, userId);

  if (path === "/") return renderHomePage(user);
  if (path === "/login") {
    return renderAuthPage(
      "login",
      user,
      safeNextUrl(url.searchParams.get("next"), "/play"),
    );
  }
  if (path === "/register") {
    return renderAuthPage(
      "register",
      user,
      safeNextUrl(url.searchParams.get("next"), "/chargen"),
    );
  }
  if (path === "/wiki" || path.startsWith("/wiki/")) {
    const q = url.searchParams.get("q") || url.searchParams.get("search") || "";
    return await renderWikiPage(path, user, q);
  }
  if (path === "/characters") {
    return await renderRosterPage(user);
  }
  if (path.startsWith("/characters/")) {
    const handle = path.slice("/characters/".length);
    return await renderCharacterSheetPage(handle, user);
  }
  if (path === "/chargen") return renderChargenPage(user);
  if (path === "/play") return renderPlayPage(user);
  if (path === "/deck") return renderDeckPage(user);
  if (path === "/messages") return renderMessagesPage(user);
  if (path === "/jobs" || path === "/requests") return renderJobsPage(user);
  if (path === "/help" || path.startsWith("/help/")) {
    return await renderHelpPage(path, user, url);
  }

  return new Response("Not Found", { status: 404 });
}

const ADMIN_THEME_FILE = join(
  Deno.cwd(),
  "public",
  "styles",
  "edgerunners-admin.css",
);

// deno-lint-ignore no-explicit-any
let _webMod: any = null;

async function themedAdminHandler(
  req: Request,
  userId: string | null,
): Promise<Response> {
  if (!_webMod) {
    const modName = "@ursamu/web";
    _webMod = await import(modName);
  }
  const res: Response = await _webMod.adminStaticHandler(req, userId);
  if (!res.ok) return res;
  const url = new URL(req.url);
  const ct = res.headers.get("content-type") || "";
  if (url.pathname.endsWith("/staff-theme.css")) {
    const baseCss = await res.text();
    let extraCss = "";
    try {
      extraCss = await Deno.readTextFile(ADMIN_THEME_FILE);
    } catch { /* ignore */ }
    const hdrs = new Headers(res.headers);
    hdrs.delete("content-length");
    return new Response(`${baseCss}\n\n${extraCss}`, {
      status: res.status,
      headers: hdrs,
    });
  }
  if (ct.includes("text/html")) {
    const html = await res.text();
    const inject =
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=JetBrains+Mono:wght@400;600;700&display=swap">' +
      '<link rel="stylesheet" href="/styles/edgerunners-admin.css?v=38">' +
      '<script src="/js/edgerunners-admin.js?v=38" defer></script>';
    const patched = html.includes("</head>")
      ? html.replace("</head>", `${inject}\n</head>`)
      : `${inject}\n${html}`;
    const hdrs = new Headers(res.headers);
    hdrs.delete("content-length");
    return new Response(patched, {
      status: res.status,
      headers: hdrs,
    });
  }
  return res;
}

export const edgerunnersFePlugin: IPlugin = {
  name: "edgerunners-fe",
  version: "1.0.0",
  description: "Edgerunners cyberpunk frontend ported from edgerunners-mux.",
  init: () => {
    registerPluginRoute("/assets", servePublicAsset);
    registerPluginRoute("/styles", servePublicAsset);
    registerPluginRoute("/js", servePublicAsset);
    registerPluginRoute("/vendor", servePublicAsset);
    registerPluginRoute("/api/edgerunners", edgerunnersApiHandler);
    registerPluginRoute("/admin", themedAdminHandler);
    registerPluginRoute("/admin/wiki", themedAdminHandler);

    const routes = [
      "/",
      "/login",
      "/register",
      "/logout",
      "/wiki",
      "/characters",
      "/chargen",
      "/play",
      "/deck",
      "/messages",
      "/jobs",
      "/requests",
      "/help",
    ];
    for (const r of routes) {
      registerPluginRoute(r, pageHandler);
    }
    registerRollCommands();
    registerLookExtensions();
    return true;
  },
  remove: () => {},
};
