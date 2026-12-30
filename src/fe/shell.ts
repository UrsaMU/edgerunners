import type { FeUser } from "./auth.ts";
import { getCachedMenuSettings } from "./menus.ts";

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface ShellOpts {
  title: string;
  mode: "home" | "login" | "app" | "wiki";
  path: string;
  user: FeUser | null;
  bodyHtml: string;
  sidebarHtml?: string;
  wikiTitle?: string;
  wikiEditHref?: string;
  extraHead?: string;
  extraScripts?: string;
  bodyClass?: string;
}

export function renderShell(opts: ShellOpts): string {
  const u = opts.user;
  const assets = "/assets";
  const { publicMenu } = getCachedMenuSettings();
  const canSee = (vis: string) => {
    if (vis === "authed") return Boolean(u);
    if (vis === "guest") return !u;
    if (vis === "staff") return Boolean(u?.isStaff);
    return true;
  };
  const nav = publicMenu
    .filter((item) => item.enabled && canSee(item.visibility))
    .map((item, idx) => ({
      num: String(idx + 1).padStart(2, "0"),
      label: item.label,
      href: item.href,
    }));

  const isCurrent = (href: string) =>
    href === "/"
      ? opts.path === "/"
      : opts.path === href || opts.path.startsWith(href + "/");

  const navLinks = nav
    .map(
      (n) =>
        `<a data-n="${n.num}" href="${n.href}"${
          isCurrent(n.href) ? ' aria-current="page"' : ""
        }>${esc(n.label)}</a>`,
    )
    .join("");

  const drawerNav = nav
    .map(
      (n) =>
        `<li><a href="${n.href}"${
          isCurrent(n.href) ? ' aria-current="page"' : ""
        }><b>${n.num}</b><span>${esc(n.label)}</span></a></li>`,
    )
    .join("");

  const avaHtml = (user: FeUser) =>
    user.avatar
      ? `<img src="${esc(user.avatar)}" alt="">`
      : `<i class="ava-i">${esc(user.initials)}</i>`;

  const sheetHref = u
    ? (u.hasSheet ? `/characters/${encodeURIComponent(u.name)}` : "/chargen")
    : "/characters";

  const userLinks: { label: string; href: string; badgeHtml?: string }[] = u
    ? [
      { label: "My +sheet", href: sheetHref },
      ...(!u.approved ? [{ label: "Chargen", href: "/chargen" }] : []),
      ...(u.approved && u.hasDeck ? [{ label: "Cyberdeck", href: "/deck" }] : []),
      {
        label: "Messages",
        href: "/messages",
        badgeHtml: ' <span class="ustaff" id="nav-mail-badge" hidden>0</span>',
      },
      { label: "Requests", href: "/jobs" },
      ...(u.isStaff
        ? [{ label: "Admin", href: "/admin/", badgeHtml: ' <span class="ustaff">STAFF</span>' }]
        : []),
    ]
    : [];

  const userMenu = u
    ? `<div class="umenu" id="umenu">
      <button id="ubtn" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="udrop">
        <span class="ava" aria-hidden="true">${avaHtml(u)}</span>
        <span id="uname">${esc(u.name)}</span>
        <span class="chev" aria-hidden="true"></span>
      </button>
      <div id="udrop" role="menu" aria-label="User menu" hidden>
        <span class="utip" aria-hidden="true"></span>
        <img class="hud" src="${assets}/hud/c4-cy.svg" alt="" style="top:-12px;right:-12px;width:170px;filter:drop-shadow(0 0 8px rgba(0,240,255,.7))">
        <img class="hud" src="${assets}/hud/c3-pk.svg" alt="" style="bottom:-12px;left:-12px;width:74px;transform:rotate(180deg);filter:drop-shadow(0 0 8px rgba(255,42,109,.7))">
        <div class="uhead">
          <span class="ava big" aria-hidden="true">${avaHtml(u)}</span>
          <span><span class="nm" id="uname2">${esc(u.name)}</span><span class="st">ONLINE</span></span>
        </div>
        <div class="ulist" id="ulist">
          ${
      userLinks.map((lnk, idx) =>
        `<a class="ui" role="menuitem" href="${lnk.href}"><b>${
          String(idx + 1).padStart(2, "0")
        }</b>${esc(lnk.label)}${lnk.badgeHtml || ""}</a>`
      ).join("")
    }
        </div>
        <div class="usep" aria-hidden="true"></div>
        <a class="ujack" role="menuitem" href="/logout">JACK OUT</a>
      </div>
    </div>`
    : "";

  const drawerUser = u
    ? `<div class="portlet">
      <h3>${esc(u.name)} // ONLINE</h3>
      <ul>
        ${
      userLinks.map((lnk) =>
        `<li><a href="${lnk.href}">${esc(lnk.label)}${lnk.href === "/admin/" ? " (STAFF)" : ""}</a></li>`
      ).join("")
    }
        <li><a href="/logout">Jack Out</a></li>
      </ul>
    </div>`
    : "";

  const bootHtml = opts.mode === "home"
    ? `<div id="boot" role="status" aria-live="polite">
  <div class="box">
    <img id="bootlogo" src="${assets}/sam-logo.svg" alt="" style="display:block;height:96px;margin-bottom:22px;filter:drop-shadow(0 0 14px rgba(192,15,2,.8))">
    <div class="bl"><i></i><span>MOUNTING NIGHT_CITY.IMG</span></div>
    <div class="bl"><i></i><span>INITIALIZING NEURAL DECK</span></div>
    <div class="bl"><i></i><span>SYNCING UPLINK TELEMETRY</span></div>
    <div class="bar"><i id="bar"></i></div>
    <div class="row"><span id="bytes">0 KB</span><span id="pct">0%</span></div>
  </div>
  <button id="skip" type="button">Skip intro</button>
</div>`
    : "";

  let mainInner = opts.bodyHtml;
  if (opts.mode === "wiki") {
    mainInner = `<div id="page2">
  <div class="wrap wiki">
    <div class="mw-body" id="mw-body">
      <div class="mw-tabs">
        <div><ul><li class="selected"><a href="${esc(opts.path)}">DATA POOL</a></li>${opts.wikiEditHref ? `<li><a href="${esc(opts.wikiEditHref)}">EDIT</a></li>` : ""}</ul></div>
        <div class="mw-tabs-r">
          <form role="search" id="wsearch" action="/wiki">
            <div class="sx">
              <span class="sq" aria-hidden="true">NET<b>//</b></span>
              <input id="wq" name="q" type="search" placeholder="Search" autocomplete="off" spellcheck="false">
            </div>
          </form>
        </div>
      </div>
      <div id="mw-page">
        ${opts.wikiTitle ? `<h1 class="firstHeading">${esc(opts.wikiTitle)}</h1>` : ""}
        <div class="mw-content" id="mw-content-text">${opts.bodyHtml}</div>
      </div>
      <div id="scanbar" aria-hidden="true"></div>
    </div>
    <aside class="mw-panel" aria-label="Wiki navigation">
      ${opts.sidebarHtml || ""}
    </aside>
  </div>
</div>`;
  }

  return `<!DOCTYPE html>
<html lang="en"${opts.path === "/play" ? ' class="pl-view"' : ""}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(opts.title)} — Edgerunners</title>
  <link rel="icon" type="image/svg+xml" href="${assets}/favicon.svg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles/edgerunners.css?v=5">
  <link rel="stylesheet" href="/styles/edgerunners-play.css?v=14">
  ${opts.extraHead || ""}
</head>
<body class="${esc(opts.bodyClass || "")}">
  <canvas id="gl" aria-hidden="true" data-assets="${assets}"></canvas>
  <div id="fallback" aria-hidden="true"></div>
  <div class="fx" aria-hidden="true"></div>
  <div id="flash" aria-hidden="true"></div>
  <div id="toast" role="status" aria-live="polite"></div>
  ${bootHtml}
  <header>
    <div class="wrap">
      <a class="logo" href="/">
        <img class="sam" src="${assets}/sam-logo.svg" alt="">
        <span class="brand">EDGERUNNERS</span>
      </a>
      <nav aria-label="Main">${navLinks}</nav>
      ${userMenu}
      <button id="burger" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="drawer">
        <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>MENU
      </button>
    </div>
  </header>
  <div id="drawer" role="dialog" aria-modal="true" aria-label="Menu" hidden>
    <div class="dr-top">
      <span class="dr-tag">// NET MENU</span>
      <button id="drclose" type="button" aria-label="Close menu">
        <span class="bars x" aria-hidden="true"><i></i><i></i><i></i></span>CLOSE
      </button>
    </div>
    <form class="dr-search" id="drsearch" role="search" action="/wiki">
      <span aria-hidden="true">NET<b>//</b></span>
      <input id="drq" name="q" type="search" placeholder="Search" autocomplete="off" spellcheck="false">
    </form>
    <div class="dr-body" id="drbody">
      <ul class="dr-main">${drawerNav}</ul>
      <div class="dr-grid">
        ${drawerUser}
        <div class="portlet">
          <h3>NAVIGATION</h3>
          <ul>
            <li><a href="/">Home</a></li>
            <li><a href="/wiki">Data Pool</a></li>
            <li><a href="/characters">Runners</a></li>
            <li><a href="/play">Play</a></li>
          </ul>
        </div>
      </div>
    </div>
    <div id="drscan" aria-hidden="true"></div>
  </div>
  <main>${mainInner}</main>
  <script src="/vendor/gsap/gsap.min.js"></script>
  <script src="/vendor/gsap/ScrollTrigger.min.js"></script>
  <script src="/vendor/gsap/SplitText.min.js"></script>
  <script src="/vendor/gsap/ScrambleTextPlugin.min.js"></script>
  <script type="module" src="/js/edgerunners-gl.js?v=2"></script>
  <script src="/js/edgerunners-ui.js" defer></script>
  <script src="/js/edgerunners-app.js?v=41" defer></script>
  ${opts.extraScripts || ""}
</body>
</html>`;
}
