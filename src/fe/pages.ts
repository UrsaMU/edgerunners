import { join, SEPARATOR } from "@std/path";
import { dbojs, getConfig } from "@ursamu/mush";
import { helpRegistry } from "jsr:@ursamu/help@^1.2.1";
import { getNote } from "@ursamu/notes";
import { type FeUser, isApprovedCpr, safeNextUrl } from "./auth.ts";
import { esc, renderShell } from "./shell.ts";
import { getCachedMenuSettings } from "./menus.ts";

function htmlRes(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
}

function safeWikiHref(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith("#")) return s;
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const u = new URL(s);
    if (u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:") {
      return u.href;
    }
  } catch { /* ignore */ }
  return null;
}

function formatInlineMd(raw: string): string {
  return esc(raw)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt, href) => {
      const safe = safeWikiHref(String(href));
      return safe ? `<img src="${esc(safe)}" alt="${alt}">` : alt;
    })
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_m, target, label) =>
      `<a href="/wiki/${esc(String(target).trim())}">${label}</a>`)
    .replace(/\[\[([^\]]+)\]\]/g, (_m, target) =>
      `<a href="/wiki/${esc(String(target).trim())}">${target}</a>`)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
      const safe = safeWikiHref(String(href));
      return safe ? `<a href="${esc(safe)}">${label}</a>` : label;
    })
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function renderInfoboxHtml(blockLines: string[]): string {
  let title = "";
  let image = "";
  let caption = "";
  const rows: string[] = [];

  for (const raw of blockLines) {
    const line = raw.trim();
    if (!line) continue;
    const h1 = /^#\s+(.+)$/.exec(line);
    if (h1) {
      title = h1[1].trim();
      continue;
    }
    const hSec = /^(?:###+|\/\/)\s*(.+)$/.exec(line);
    if (hSec) {
      rows.push(`<tr><th colspan="2" class="ib-head">${esc(hSec[1].trim())}</th></tr>`);
      continue;
    }
    const mdImg = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line);
    if (mdImg) {
      const safe = safeWikiHref(mdImg[2].trim());
      if (safe) image = safe;
      if (mdImg[1].trim()) caption = mdImg[1].trim();
      continue;
    }
    const altImg = /^!\(([^)]+)\)\[([^\]]*)\]$/.exec(line);
    if (altImg) {
      const safe = safeWikiHref(altImg[1].trim());
      if (safe) image = safe;
      if (altImg[2].trim()) caption = altImg[2].trim();
      continue;
    }
    const kv = /^([A-Za-z0-9 _/-]{1,32}):\s+(.+)$/.exec(line);
    if (kv) {
      const key = kv[1].trim();
      const val = kv[2].trim();
      const klc = key.toLowerCase();
      if (klc === "title") title = val;
      else if (klc === "image") {
        const safe = safeWikiHref(val);
        if (safe) image = safe;
      } else if (klc === "caption") caption = val;
      else rows.push(`<tr><th>${esc(key)}</th><td>${formatInlineMd(val)}</td></tr>`);
      continue;
    }
    rows.push(`<tr><td colspan="2" class="ib-text">${formatInlineMd(line)}</td></tr>`);
  }

  const head = title ? `<caption>${esc(title)}</caption>` : "";
  const imgRow = image
    ? `<tr><td colspan="2" class="ib-img"><img src="${esc(image)}" alt="${esc(title || caption || "Infobox image")}"></td></tr>`
    : "";
  const capRow = caption
    ? `<tr><td colspan="2" class="ib-cap">${formatInlineMd(caption)}</td></tr>`
    : "";
  return `<div class="tframe ib"><table class="infobox">${head}${imgRow}${capRow}${rows.join("")}</table></div>`;
}

function mdToHtml(md: string): string {
  const lines = md.replace(/<!--\s*blurb:[\s\S]*?-->\s*/gi, "").replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inList = false;
  let inTable = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trimEnd();
    const isFenceBox = /^```infobox\s*$/i.test(l.trim());
    const isColonBox = /^:::infobox\s*$/i.test(l.trim());
    if (isFenceBox || isColonBox) {
      if (inList) { out.push("</ul>"); inList = false; }
      if (inTable) { out.push("</tbody></table>"); inTable = false; }
      const endRe = isFenceBox ? /^```\s*$/ : /^:::\s*$/;
      const boxLines: string[] = [];
      i++;
      while (i < lines.length && !endRe.test(lines[i].trim())) {
        boxLines.push(lines[i]);
        i++;
      }
      out.push(renderInfoboxHtml(boxLines));
      continue;
    }
    if (/^\|.+\|$/.test(l.trim())) {
      if (inList) { out.push("</ul>"); inList = false; }
      const cells = l.trim().slice(1, -1).split("|").map((c) => c.trim());
      if (cells.every((c) => /^[-:]+$/.test(c))) continue;
      if (!inTable) {
        out.push("<table><tbody>");
        inTable = true;
      }
      out.push(`<tr>${cells.map((c) => `<td>${formatInlineMd(c)}</td>`).join("")}</tr>`);
      continue;
    }
    if (inTable) { out.push("</tbody></table>"); inTable = false; }

    if (/^###\s+(.+)/.test(l)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<h3>${formatInlineMd(l.replace(/^###\s+/, ""))}</h3>`);
    } else if (/^##\s+(.+)/.test(l)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<h2>${formatInlineMd(l.replace(/^##\s+/, ""))}</h2>`);
    } else if (/^#\s+(.+)/.test(l)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<h1>${formatInlineMd(l.replace(/^#\s+/, ""))}</h1>`);
    } else if (/^[-*]\s+(.+)/.test(l)) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push(`<li>${formatInlineMd(l.replace(/^[-*]\s+/, ""))}</li>`);
    } else if (l.trim() === "") {
      if (inList) { out.push("</ul>"); inList = false; }
    } else {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<p>${formatInlineMd(l)}</p>`);
    }
  }
  if (inList) out.push("</ul>");
  if (inTable) out.push("</tbody></table>");
  return out.join("\n");
}

export function renderHomePage(user: FeUser | null): Response {
  const fp = getCachedMenuSettings().frontPage;
  const defaultPort = String(getConfig<number>("server.telnet", 4201) ?? 4201);
  const telnetPort = fp.uplinkPort || defaultPort;
  const host = fp.uplinkHost || "localhost";
  const ticker = fp.tickerText.endsWith(" ") ? fp.tickerText : `${fp.tickerText} `;
  const uplinkHtml = fp.showUplink
    ? `<div class="uplink">
          <div class="fr" style="inset:0;background:var(--c);opacity:.75"></div>
          <div class="fr" style="inset:2px;background:linear-gradient(170deg,rgba(0,240,255,.05),rgba(6,8,16,.92) 40%);backdrop-filter:blur(8px)"></div>
          <img class="hud" src="/assets/hud/c4-cy.svg" alt="" style="top:-10px;right:-10px;width:250px;filter:drop-shadow(0 0 10px rgba(0,240,255,.7))">
          <img class="hud" src="/assets/hud/c3-pk.svg" alt="" style="bottom:-14px;left:-14px;width:118px;transform:rotate(180deg);filter:drop-shadow(0 0 10px rgba(255,42,109,.7))">
          <div class="hz" style="color:var(--y);left:120px;right:34px;bottom:14px"></div>
          <div style="position:relative;z-index:2">
            <div class="lab">// UPLINK</div>
            <div class="hpf"><span class="pre">HOST<b>//</b></span><code id="uhost">${esc(host)}</code></div>
            <div class="hpf"><span class="pre">PORT<b>//</b></span><code id="uport">${esc(telnetPort)}</code></div>
            <button id="copy" type="button" aria-label="Copy host and port">COPY</button>
          </div>
        </div>`
    : "";
  const tickerHtml = fp.showTicker
    ? `<div class="ticker" aria-hidden="true"><div>${esc(ticker.repeat(4))}</div></div>`
    : "";
  const bodyHtml = `<section id="hero">
    <div class="wrap hero-in">
      <p class="tag"><img class="tagbg" src="/assets/hud/tag-pk.svg" alt=""><i></i>${esc(fp.tag)}</p>
      <h1 class="title" id="title" data-text="${esc(fp.title)}">${esc(fp.title)}</h1>
      <p class="sub">${esc(fp.subtitle)}</p>
      <div class="hrow">
        <div class="hrow-copy">
          <p class="lede">${esc(fp.lede)}</p>
          <div class="ctas">
            <a class="btn" href="${user ? "/play" : "/login"}">${esc(fp.primaryCtaLabel)}</a>
            <a class="btn ghost" href="${esc(fp.secondaryCtaHref)}">${esc(fp.secondaryCtaLabel)}</a>
          </div>
        </div>
        ${uplinkHtml}
      </div>
    </div>
    ${tickerHtml}
  </section>`;
  return htmlRes(
    renderShell({
      title: "Home",
      mode: "home",
      path: "/",
      user,
      bodyHtml,
    }),
  );
}

export function renderAuthPage(
  mode: "login" | "register",
  user: FeUser | null,
  nextUrl: string,
): Response {
  const isReg = mode === "register";
  const bodyHtml = `<section id="loginview" aria-labelledby="firstHeading">
    <div class="wrap lg-wrap">
      <div class="lg-panel">
        <div class="lg-hz" aria-hidden="true"></div>
        <div class="lg-head"><span class="lg-tag">// AUTH REQUIRED</span><span class="lg-bc" aria-hidden="true"></span></div>
        <h1 class="lg-title" id="firstHeading">${isReg ? "CREATE RUNNER" : "JACK IN"}</h1>
        <p class="lg-sub">${
    isReg
      ? "Register a new Night City handle and neural passcode."
      : "Authenticate your runner handle to connect to Night City."
  }</p>
        <form id="ed-auth-form" data-mode="${mode}" data-next="${esc(safeNextUrl(nextUrl, mode === "register" ? "/chargen" : "/play"))}">
          <div style="display:grid;gap:12px;margin-top:14px">
            <label style="display:grid;gap:4px">
              <span style="font:600 11px var(--mono);letter-spacing:.14em;color:var(--c)">HANDLE</span>
              <input name="username" type="text" required autocomplete="username" style="padding:10px 12px;background:#05040a;border:1px solid rgba(0,240,255,.45);color:#fff;font:14px var(--mono)">
            </label>
            ${
    isReg
      ? `<label style="display:grid;gap:4px">
              <span style="font:600 11px var(--mono);letter-spacing:.14em;color:var(--c)">EMAIL</span>
              <input name="email" type="email" required autocomplete="email" style="padding:10px 12px;background:#05040a;border:1px solid rgba(0,240,255,.45);color:#fff;font:14px var(--mono)">
            </label>`
      : ""
  }
            <label style="display:grid;gap:4px">
              <span style="font:600 11px var(--mono);letter-spacing:.14em;color:var(--c)">PASSCODE${
    isReg ? " (MIN 8 CHARS)" : ""
  }</span>
              <input name="password" type="password" required${
    isReg ? ' minlength="8"' : ""
  } autocomplete="${
    isReg ? "new-password" : "current-password"
  }" style="padding:10px 12px;background:#05040a;border:1px solid rgba(0,240,255,.45);color:#fff;font:14px var(--mono)">
            </label>
            <p id="ed-auth-err" style="margin:0;color:var(--p);font:600 12px var(--mono)"></p>
            <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:4px">
              <button type="submit" class="jb-btn yl">${isReg ? "Register Handle" : "Jack In"}</button>
              <a class="jb-btn" href="${isReg ? "/login" : "/register"}">${
    isReg ? "Already have a handle?" : "Create new handle"
  }</a>
            </div>
          </div>
        </form>
      </div>
      <div class="lg-side" aria-hidden="true">
        <div class="lg-side-hd"><span>// NET TERMINAL</span><i class="lg-led"></i></div>
        <div class="lg-kv">
          <p><b>NODE</b><span>NC-URSA-07</span></p>
          <p><b>PROTO</b><span>JWT-AUTH</span></p>
          <p><b>CIPHER</b><span>XCHACHA20</span></p>
          <p><b>STATUS</b><span class="g">ACCEPTING HANDLES</span></p>
        </div>
        <div class="lg-term" id="lg-term">
          <div class="lg-tline">&gt; MOUNTING NEURAL_DECK... <span class="g">OK</span></div>
          <div class="lg-tline">&gt; AUTH_GATEWAY: <span class="y">ONLINE</span></div>
          <div class="lg-tline">&gt; AWAITING RUNNER_KEY <span class="lg-cur">█</span></div>
        </div>
      </div>
    </div>
  </section>`;
  return htmlRes(
    renderShell({
      title: isReg ? "Register" : "Jack In",
      mode: "login",
      path: isReg ? "/register" : "/login",
      user,
      bodyHtml,
    }),
  );
}

export interface WikiEntry {
  slug: string;
  title: string;
  draft: boolean;
  featured: boolean;
  readLock: string;
  tags: string[];
  image: string;
  body: string;
  excerpt: string;
  section: string;
}

export interface DataPoolCategory {
  id: string;
  name: string;
  slugs: string[];
}

export interface DataPoolSettings {
  configured: boolean;
  priorityLabel: string;
  prioritySlugs: string[];
  hiddenSlugs: string[];
  hiddenSections: string[];
  categories?: DataPoolCategory[];
}

const DATAPOOL_SETTINGS_PATH = join(Deno.cwd(), "data", "datapool.json");

export async function loadDataPoolSettings(): Promise<DataPoolSettings> {
  const defaults: DataPoolSettings = {
    configured: false,
    priorityLabel: "DATA POOL // PRIORITY SHARDS",
    prioritySlugs: [],
    hiddenSlugs: [],
    hiddenSections: [],
  };
  try {
    const raw = await Deno.readTextFile(DATAPOOL_SETTINGS_PATH);
    const parsed = JSON.parse(raw);
    return {
      configured: parsed?.configured === true,
      priorityLabel: typeof parsed?.priorityLabel === "string" && parsed.priorityLabel.trim()
        ? parsed.priorityLabel.trim()
        : defaults.priorityLabel,
      prioritySlugs: Array.isArray(parsed?.prioritySlugs)
        ? parsed.prioritySlugs.map((s: unknown) => String(s))
        : [],
      hiddenSlugs: Array.isArray(parsed?.hiddenSlugs)
        ? parsed.hiddenSlugs.map((s: unknown) => String(s))
        : [],
      hiddenSections: Array.isArray(parsed?.hiddenSections)
        ? parsed.hiddenSections.map((s: unknown) => String(s))
        : [],
      categories: Array.isArray(parsed?.categories)
        ? parsed.categories
          // deno-lint-ignore no-explicit-any
          .map((c: any) => ({
            id: String(c?.id || c?.name || "").trim(),
            name: String(c?.name || "").trim(),
            slugs: Array.isArray(c?.slugs)
              ? c.slugs.map((s: unknown) => String(s).trim()).filter(Boolean)
              : [],
          }))
          .filter((c: DataPoolCategory) => c.name.length > 0)
        : undefined,
    };
  } catch {
    return defaults;
  }
}

export async function saveDataPoolSettings(
  next: DataPoolSettings,
): Promise<void> {
  await Deno.mkdir(join(Deno.cwd(), "data"), { recursive: true });
  await Deno.writeTextFile(
    DATAPOOL_SETTINGS_PATH,
    JSON.stringify(next, null, 2),
  );
}

export interface HelpSidebarSettings {
  configured: boolean;
  hiddenSections: string[];
  pinnedTopics: string[];
}

const HELP_SIDEBAR_SETTINGS_PATH = join(
  Deno.cwd(),
  "data",
  "help-sidebar.json",
);

export async function loadHelpSidebarSettings(): Promise<HelpSidebarSettings> {
  const defaults: HelpSidebarSettings = {
    configured: false,
    hiddenSections: [],
    pinnedTopics: [],
  };
  try {
    const raw = await Deno.readTextFile(HELP_SIDEBAR_SETTINGS_PATH);
    const parsed = JSON.parse(raw);
    return {
      configured: parsed?.configured === true,
      hiddenSections: Array.isArray(parsed?.hiddenSections)
        ? parsed.hiddenSections
          .map((s: unknown) => String(s).trim().toLowerCase())
          .filter(Boolean)
        : [],
      pinnedTopics: Array.isArray(parsed?.pinnedTopics)
        ? parsed.pinnedTopics
          .map((s: unknown) => String(s).trim())
          .filter(Boolean)
        : [],
    };
  } catch {
    return defaults;
  }
}

export async function saveHelpSidebarSettings(
  next: HelpSidebarSettings,
): Promise<void> {
  await Deno.mkdir(join(Deno.cwd(), "data"), { recursive: true });
  await Deno.writeTextFile(
    HELP_SIDEBAR_SETTINGS_PATH,
    JSON.stringify(next, null, 2),
  );
}

function parseFrontmatter(raw: string): {
  meta: Record<string, string>;
  body: string;
} {
  const norm = raw.replace(/\r\n/g, "\n");
  if (!norm.startsWith("---\n")) return { meta: {}, body: norm };
  const end = norm.indexOf("\n---\n", 4);
  if (end < 0) return { meta: {}, body: norm };
  const fmBlock = norm.slice(4, end);
  const body = norm.slice(end + 5);
  const meta: Record<string, string> = {};
  for (const line of fmBlock.split("\n")) {
    const idx = line.indexOf(":");
    if (idx < 1) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    meta[k] = v;
  }
  return { meta, body };
}

function makeExcerpt(body: string, meta?: Record<string, string>): string {
  const fmBlurb = meta?.blurb || meta?.summary || meta?.description || "";
  if (fmBlurb.trim()) {
    const b = fmBlurb.trim();
    return b.length <= 155 ? b : `${b.slice(0, 152).trimEnd()}...`;
  }
  const commentBlurb = /<!--\s*blurb:\s*([\s\S]*?)\s*-->/i.exec(body);
  if (commentBlurb && commentBlurb[1].trim()) {
    const b = commentBlurb[1].replace(/\s+/g, " ").trim();
    return b.length <= 155 ? b : `${b.slice(0, 152).trimEnd()}...`;
  }
  const clean = body
    .replace(/```infobox[\s\S]*?```/gi, "")
    .replace(/:::infobox[\s\S]*?:::/gi, "")
    .replace(/<!--\s*blurb:[\s\S]*?-->/gi, "")
    .replace(/^#+\s+.*$/gm, "")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/!\([^)]+\)\[[^\]]*\]/g, "")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\|.*\|$/gm, "")
    .replace(/[*_`>#-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= 155) return clean;
  return `${clean.slice(0, 152).trimEnd()}...`;
}

export async function loadWikiEntries(
  wikiRoot: string,
  user: FeUser | null,
): Promise<WikiEntry[]> {
  const entries: WikiEntry[] = [];
  async function walk(dir: string, prefix = "") {
    try {
      for await (const e of Deno.readDir(dir)) {
        if (e.name.startsWith(".") || e.name.startsWith("_")) continue;
        if (e.isDirectory) {
          await walk(join(dir, e.name), prefix ? `${prefix}/${e.name}` : e.name);
        } else if (e.name.endsWith(".md")) {
          const slug = (prefix ? `${prefix}/` : "") + e.name.replace(/\.md$/, "");
          const raw = await Deno.readTextFile(join(dir, e.name));
          const { meta, body } = parseFrontmatter(raw);
          const draft = meta.draft === "true";
          const readLock = (meta.readLock || "public").toLowerCase();
          if (draft && !user?.isStaff) continue;
          if (readLock === "staff" && !user?.isStaff) continue;
          if (readLock === "connected" && !user) continue;

          const tagsRaw = (meta.tags || "").replace(/^\[|\]$/g, "");
          const tags = tagsRaw
            ? tagsRaw.split(",").map((t) => t.trim()).filter(Boolean)
            : [];
          const imgMatch = body.match(/!\[[^\]]*\]\(([^)]+)\)/);
          const image = meta.image || meta.cover || (imgMatch ? imgMatch[1] : "");
          const title = meta.title || slug.split("/").pop()?.replace(/[-_]/g, " ") || slug;
          const section = slug.includes("/") ? slug.split("/")[0] : "general";

          entries.push({
            slug,
            title,
            draft,
            featured: meta.featured === "true",
            readLock,
            tags,
            image,
            body,
            excerpt: makeExcerpt(body, meta),
            section,
          });
        }
      }
    } catch { /* ignore */ }
  }
  await walk(wikiRoot);
  entries.sort((a, b) => a.slug.localeCompare(b.slug));
  return entries;
}

function renderDpCard(entry: WikiEntry, idx: number, withMedia = false): string {
  const num = String(idx + 1).padStart(2, "0");
  const imgSrc = entry.image || (withMedia ? "/assets/city.jpg" : "");
  return `<a class="dp-card" href="/wiki/${esc(entry.slug)}">
    ${
    imgSrc
      ? `<div class="dp-card-media">
        <img src="${esc(imgSrc)}" alt="${esc(entry.title)}" loading="lazy">
        <span class="dp-shard-tag">// SHARD ${num}</span>
      </div>`
      : ""
  }
    <div class="dp-card-body">
      <div class="dp-card-title">${esc(entry.title)}</div>
      ${entry.excerpt ? `<p class="dp-card-excerpt">${esc(entry.excerpt)}</p>` : ""}
    </div>
    <div class="dp-card-foot">
      <span>ACCESS FILE // ${num}${entry.tags.length ? ` · ${esc(entry.tags.slice(0, 3).join(" / ").toUpperCase())}` : ""}</span>
      <span class="dp-arrow">READ &gt;&gt;</span>
    </div>
  </a>`;
}

const SECTION_ORDER = ["general", "locations", "lore", "rules", "commands", "help"];

const SECTION_LABELS: Record<string, string> = {
  general: "NET // ARCHIVES",
  locations: "LOCATIONS // DISTRICTS",
  lore: "LORE // FILES",
  rules: "RULES // PROTOCOLS",
  commands: "COMMANDS // INTERFACE",
  help: "HELP // SUPPORT",
};

function sortEntriesSensibly(list: WikiEntry[]): WikiEntry[] {
  return [...list].sort((a, b) => {
    if (a.slug === "home") return -1;
    if (b.slug === "home") return 1;
    return a.title.localeCompare(b.title);
  });
}

function buildDataPoolGroups(
  publicEntries: WikiEntry[],
  dpSettings: DataPoolSettings,
): { id: string; label: string; items: WikiEntry[] }[] {
  const hiddenSlugs = new Set(dpSettings.hiddenSlugs);
  const hiddenSections = new Set(dpSettings.hiddenSections);
  const bySlug = new Map(publicEntries.map((e) => [e.slug, e]));
  const used = new Set<string>();
  const groups: { id: string; label: string; items: WikiEntry[] }[] = [];

  if (dpSettings.configured && Array.isArray(dpSettings.categories)) {
    for (const cat of dpSettings.categories) {
      const items: WikiEntry[] = [];
      for (const slug of cat.slugs) {
        if (used.has(slug) || hiddenSlugs.has(slug)) continue;
        const entry = bySlug.get(slug);
        if (!entry) continue;
        used.add(slug);
        items.push(entry);
      }
      if (items.length) {
        groups.push({ id: cat.id || cat.name, label: cat.name, items });
      }
    }
    return groups;
  }

  const remaining = publicEntries.filter(
    (e) => !used.has(e.slug) && !hiddenSlugs.has(e.slug) && !hiddenSections.has(e.section),
  );

  const bySec = new Map<string, WikiEntry[]>();
  for (const e of remaining) {
    const arr = bySec.get(e.section) ?? [];
    arr.push(e);
    bySec.set(e.section, arr);
  }

  const secKeys = Array.from(bySec.keys()).sort((a, b) => {
    const ia = SECTION_ORDER.indexOf(a);
    const ib = SECTION_ORDER.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b);
  });

  for (const sec of secKeys) {
    const items = sortEntriesSensibly(bySec.get(sec) ?? []);
    if (items.length) {
      groups.push({
        id: sec,
        label: SECTION_LABELS[sec] || `${sec.toUpperCase()} // SHARDS`,
        items,
      });
    }
  }

  return groups;
}

export async function renderWikiPage(
  pathname: string,
  user: FeUser | null,
  searchQuery = "",
): Promise<Response> {
  const wikiRoot = join(Deno.cwd(), "wiki");
  const entries = await loadWikiEntries(wikiRoot, user);
  const publicEntries = entries.filter(
    (e) => !e.draft && e.readLock === "public",
  );
  const dpSettings = await loadDataPoolSettings();
  const dpGroups = buildDataPoolGroups(publicEntries, dpSettings);

  const sidebarHtml = dpGroups.length
    ? dpGroups
      .map((g) => `<div class="portlet"><h3>${esc(g.label)}</h3><ul>${
        g.items.map((e) => `<li><a href="/wiki/${esc(e.slug)}">${esc(e.title)}</a></li>`).join("")
      }</ul></div>`)
      .join("")
    : '<div class="portlet"><h3>DATA POOL</h3><ul><li><a href="/wiki/home">Home</a></li></ul></div>';

  const rawSlug = pathname.replace(/^\/wiki\/?/, "").replace(/\.md$/i, "");
  const isHub = rawSlug === "" || rawSlug.toLowerCase() === "data_pool";

  if (isHub) {
    const hiddenSlugs = new Set(dpSettings.hiddenSlugs);
    const hiddenSections = new Set(dpSettings.hiddenSections);
    const visibleEntries = publicEntries.filter((e) =>
      !hiddenSlugs.has(e.slug) && !hiddenSections.has(e.section)
    );

    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? visibleEntries.filter((e) =>
        e.title.toLowerCase().includes(q) ||
        e.slug.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q)) ||
        e.body.toLowerCase().includes(q)
      )
      : visibleEntries;

    let mainSections = "";
    if (q) {
      mainSections = `<div class="dp-section">
        <div class="dp-sec-label">DATA POOL // SEARCH: "${esc(searchQuery.trim())}" (${filtered.length})</div>
        <div class="dp-cards">${
        filtered.length
          ? filtered.map((e, i) => renderDpCard(e, i, i === 0)).join("")
          : `<p>No shards matched <code>${esc(searchQuery.trim())}</code>. <a href="/wiki">Reset Data Pool</a></p>`
      }</div>
      </div>`;
    } else {
      mainSections = dpGroups
        .map((g, gi) => `<div class="dp-section">
          <div class="dp-sec-label">${esc(g.label)}</div>
          <div class="dp-cards">${g.items.map((e, i) => renderDpCard(e, i, gi === 0 && i === 0)).join("")}</div>
        </div>`)
        .join("") ||
        `<div class="dp-section"><div class="dp-sec-label">DATA POOL</div><p>No Data Pool shards are currently visible.</p></div>`;
    }

    const hubHtml = `<div class="dp-main">${mainSections}</div>`;

    return htmlRes(
      renderShell({
        title: "Data Pool",
        mode: "wiki",
        path: pathname,
        user,
        wikiTitle: "DATA POOL",
        wikiEditHref: user?.isStaff ? "/admin/wiki" : undefined,
        bodyHtml: hubHtml,
        sidebarHtml,
      }),
    );
  }

  const safeSlug = rawSlug.replace(/[^a-zA-Z0-9/_-]/g, "").replace(/^\/+/, "");
  const matched = entries.find((e) => e.slug === safeSlug);
  let md = matched?.body || "";
  let pageTitle = matched?.title.toUpperCase() || safeSlug.toUpperCase();
  if (!matched) {
    const candidate = join(wikiRoot, `${safeSlug}.md`);
    if (candidate.startsWith(wikiRoot + SEPARATOR)) {
      try {
        const raw = await Deno.readTextFile(candidate);
        const parsed = parseFrontmatter(raw);
        const isDraft = String(parsed.meta.draft || "").toLowerCase() === "true";
        const readLock = String(parsed.meta.readLock || "").toLowerCase();
        if ((isDraft || readLock === "staff") && !user?.isStaff) {
          md = `# ACCESS DENIED\n\nStaff clearance required for \`${safeSlug}\`.`;
          pageTitle = "ACCESS DENIED";
        } else {
          md = parsed.body;
          pageTitle = (parsed.meta.title || safeSlug).toUpperCase();
        }
      } catch {
        md = `# ${safeSlug}\n\nNo Data Pool entry found for \`${safeSlug}\`.`;
      }
    } else {
      md = `# ${safeSlug}\n\nNo Data Pool entry found for \`${safeSlug}\`.`;
    }
  }

  const editHref = user?.isStaff && safeSlug
    ? `/admin/wiki/edit/${safeSlug.split("/").map(encodeURIComponent).join("/")}`
    : undefined;

  return htmlRes(
    renderShell({
      title: pageTitle,
      mode: "wiki",
      path: pathname,
      user,
      wikiTitle: pageTitle,
      wikiEditHref: editHref,
      bodyHtml: mdToHtml(md),
      sidebarHtml,
    }),
  );
}

export async function renderRosterPage(user: FeUser | null): Promise<Response> {
  const all = await dbojs.query({});
  const players = all.filter((o) =>
    String(o.flags || "").toLowerCase().includes("player")
  );
  const cards = players.map((p) => {
    const name = String(p.data?.name || p.id);
    // deno-lint-ignore no-explicit-any
    const cpr: any = p.data?.cpr || {};
    const role = String(cpr.role || "Unslotted");
    const rank = String(cpr.roleRank ?? cpr.role_rank ?? 0);
    const av = String(p.data?.avatar || "");
    const avHtml = av
      ? `<img src="${esc(av)}" alt="${esc(name)}" loading="lazy">`
      : `<div class="char-ava-fallback">${esc(name.slice(0, 2).toUpperCase())}</div>`;
    return `<a class="char-card" href="/characters/${encodeURIComponent(name)}">
      <div class="char-card-img">${avHtml}</div>
      <div class="char-card-info">
        <div class="char-card-handle">@${esc(name)}</div>
        <div class="char-card-meta"><span class="char-role">${esc(role)}</span><span class="char-rank">RANK ${esc(rank)}</span></div>
      </div>
    </a>`;
  }).join("");

  const bodyHtml = `<section class="wrap" style="padding:26px 24px 60px">
    <div class="char-roster-head"><span class="char-count">// ${players.length} ACTIVE RUNNERS</span></div>
    <div class="char-grid">${cards || '<p class="char-empty">No registered runners yet.</p>'}</div>
  </section>`;

  return htmlRes(
    renderShell({
      title: "Characters",
      mode: "app",
      path: "/characters",
      user,
      bodyHtml,
    }),
  );
}

export async function renderCharacterSheetPage(
  handle: string,
  user: FeUser | null,
): Promise<Response> {
  const all = await dbojs.query({});
  const lower = decodeURIComponent(handle).trim().toLowerCase();
  const obj = all.find(
    (o) =>
      String(o.flags || "").toLowerCase().includes("player") &&
      String(o.data?.name || "").toLowerCase() === lower,
  );
  if (!obj) {
    return htmlRes(
      renderShell({
        title: "Not Found",
        mode: "app",
        path: `/characters/${handle}`,
        user,
        bodyHtml: `<section class="wrap" style="padding:40px 24px"><h1>Runner not found</h1><p><a class="jb-btn" href="/characters">Back to Roster</a></p></section>`,
      }),
      404,
    );
  }

  const name = String(obj.data?.name || obj.id);
  // deno-lint-ignore no-explicit-any
  const cpr: any = obj.data?.cpr || null;
  const approved = isApprovedCpr(obj);
  const canEdit = Boolean(
    user && (user.id === obj.id || user.isStaff),
  );
  const avatar = String(obj.data?.avatar || "");
  const portraitHtml = avatar
    ? `<img src="${esc(avatar)}" alt="${esc(name)}">`
    : `<div class="char-portrait-empty"><span>NETWATCH // NO SIGNAL</span><b>@${esc(name)}</b></div>`;

  const role = String(cpr?.role || "Unslotted");
  const ability = String(cpr?.roleAbility || cpr?.role_ability || "");
  const rank = Number(cpr?.roleRank ?? cpr?.role_rank ?? 0);
  const stats = cpr?.stats || {};
  const skills = cpr?.skills || {};
  const chrome = Array.isArray(cpr?.cyberware || cpr?.chrome)
    ? (cpr.cyberware || cpr.chrome)
    : [];
  const invObjs = await dbojs.query({ location: obj.id });
  const invThings = invObjs
    .filter((o) => String(o.flags || "").toLowerCase().includes("thing"))
    .map((o) => {
      const itemCpr = o.data?.cpr as Record<string, unknown> | undefined;
      return {
        thingId: String(o.id),
        name: String(o.data?.name || o.id),
        kind: String(itemCpr?.kind || "gear"),
        detail: String(itemCpr?.detail || o.data?.description || ""),
        equipped: Boolean(o.data?.equipped),
      };
    });

  const rawGear = invThings.length
    ? invThings
    : (Array.isArray(cpr?.gear) && cpr.gear.length
      ? cpr.gear
      : (Array.isArray(cpr?.roleData?.startingGear)
        ? cpr.roleData.startingGear.map((nm: unknown) => ({
          name: String(nm).replace(/_/g, " "),
          kind: "gear",
          detail: "Starting Kit",
        }))
        : []));
  const gear = rawGear;

  const bodyVal = Number(stats.BODY ?? stats.body ?? 5);
  const willVal = Number(stats.WILL ?? stats.will ?? 5);
  const baseEmp = Number(stats.EMP ?? stats.emp ?? 5);
  const maxHp = Number(
    cpr?.hp?.max ?? cpr?.maxHp ?? cpr?.max_hp ??
      (10 + 5 * Math.ceil((bodyVal + willVal) / 2)),
  );
  const hp = Number(
    cpr?.hp?.current ?? (typeof cpr?.hp === "number" ? cpr.hp : maxHp),
  );
  const hpPct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)));
  const hl = Number(cpr?.hl ?? cpr?.humanityLoss ?? 0);
  const baseHum = Math.max(1, baseEmp * 10);
  const hum = Number(
    cpr?.humanity?.current ??
      (typeof cpr?.humanity === "number" ? cpr.humanity : undefined) ??
      cpr?.hum ??
      Math.max(0, baseHum - hl),
  );
  const humPct = Math.max(0, Math.min(100, Math.round((hum / baseHum) * 100)));
  const effEmp = Math.floor(Math.max(0, hum) / 10);
  const eb = Number(cpr?.eurodollars ?? cpr?.eb ?? cpr?.eddies ?? 0);
  const sw = Math.ceil(maxHp / 2);
  const woundState = hp <= 0
    ? "MORTAL"
    : hum < 20
    ? "PSYCHO"
    : hp <= sw
    ? "WOUNDED"
    : "HEALTHY";

  let bodySp = 0;
  let headSp = 0;
  for (const g of gear) {
    const gk = String(g.kind || g.category || "").toLowerCase();
    const gd = String(g.detail || "");
    if (g.equipped && gk === "armor") {
      const hm = /^Head\s+SP\s+(\d+)/i.exec(gd);
      const bm = /^SP\s+(\d+)/i.exec(gd);
      if (hm) headSp = Math.max(headSp, Number(hm[1]));
      else if (bm) bodySp = Math.max(bodySp, Number(bm[1]));
    }
  }

  const statOrder = ["INT", "REF", "DEX", "TECH", "COOL", "WILL", "LUCK", "MOVE", "BODY", "EMP"];
  const statsHtml = statOrder
    .map((s) => {
      const v = Number(stats[s] ?? stats[s.toLowerCase()] ?? 0);
      return `<div class="ed-stat-tile"><span>${s}</span><b>${v}</b></div>`;
    })
    .join("");

  const gearHtml = gear.length
    ? `<ul class="ed-chip-list">${
      gear
        // deno-lint-ignore no-explicit-any
        .map((g: any, idx: number) => {
          const gk = String(g.kind || g.category || "gear").toLowerCase();
          const gn = String(g.name || g.id || "Item");
          const gd = String(g.detail || "");
          const isEq = Boolean(g.equipped);
          const isShield = gk === "armor" &&
            (/shield/i.test(gn) || /cover/i.test(gd));
          const eqBadge = isEq
            ? ` <span class="ed-gear-eq">[${gk === "armor" && !isShield ? "WORN" : "ARMED"}]</span>`
            : "";
          let btn = "";
          if (canEdit && (gk === "weapon" || gk === "armor")) {
            const act = isEq ? "unequip" : "equip";
            const lbl = isEq
              ? (gk === "armor" && !isShield ? "REMOVE" : "STOW")
              : (gk === "armor" && !isShield ? "WEAR" : "ARM");
            const idAttr = g.thingId
              ? `data-ed-thing="${esc(String(g.thingId))}"`
              : `data-ed-gear="${idx}"`;
            btn = ` <button type="button" class="ed-gear-btn${isEq ? " active" : ""}" ${idAttr} data-ed-act="${act}" data-ed-handle="${esc(name)}">${lbl}</button>`;
          }
          const dbTag = g.thingId ? ` <span class="ed-chip-id">[#${esc(String(g.thingId))}]</span>` : "";
          return `<li${isEq ? ' class="ed-gear-item-eq"' : ""}><div class="ed-chip-row"><span class="ed-chip-name">${esc(gn)}${dbTag}${eqBadge}</span><span class="ed-chip-meta">${esc(gk.toUpperCase())} <b>${esc(gd)}</b>${btn}</span></div></li>`;
        })
        .join("")
    }</ul>`
    : '<p class="ed-sheet-empty">NO GEAR EQUIPPED</p>';

  const FOUNDATION_SLOTS: Record<string, number> = {
    "neural link": 5,
    "cyberaudio suite": 3,
    "cybereye": 3,
    "cyberarm": 4,
    "cyberleg": 3,
  };
  const SUBSYSTEM_PARENT: Record<string, string> = {
    "sandevistan": "neural link",
    "kerenzikov": "neural link",
    "interface plugs": "neural link",
    "chipware socket": "neural link",
    "audio recorder": "cyberaudio suite",
    "internal agent": "cyberaudio suite",
    "amplified hearing": "cyberaudio suite",
    "voice stress analyzer": "cyberaudio suite",
    "microoptics": "cybereye",
    "teleoptics": "cybereye",
    "targeting scope": "cybereye",
    "low light": "cybereye",
    "chyron": "cybereye",
  };
  const normCw = (s: string) => s.toLowerCase().replace(/_/g, " ").trim();
  // deno-lint-ignore no-explicit-any
  const chromeByParent = new Map<string, any[]>();
  // deno-lint-ignore no-explicit-any
  const rootChrome: any[] = [];
  for (const cw of chrome) {
    const nm = normCw(String(cw.name || cw.id || ""));
    const parentRaw = String(
      cw.parent || cw.requiresFoundation || SUBSYSTEM_PARENT[nm] || "",
    );
    const parentKey = normCw(parentRaw);
    const hasParentInstalled = parentKey &&
      // deno-lint-ignore no-explicit-any
      chrome.some((p: any) => normCw(String(p.name || p.id || "")) === parentKey);
    if (hasParentInstalled) {
      const list = chromeByParent.get(parentKey) ?? [];
      list.push(cw);
      chromeByParent.set(parentKey, list);
    } else {
      rootChrome.push(cw);
    }
  }
  const chromeHtml = rootChrome.length
    ? `<ul class="ed-chip-list ed-chip-tree">${
      rootChrome
        // deno-lint-ignore no-explicit-any
        .map((cw: any) => {
          const nm = String(cw.name || cw.id).replace(/_/g, " ");
          const key = normCw(nm);
          const kids = chromeByParent.get(key) ?? [];
          const maxSlots = Number(cw.optionSlots ?? cw.slots ?? FOUNDATION_SLOTS[key] ?? 0);
          const slotsBadge = maxSlots > 0
            ? ` <span class="ed-chip-slots">[${kids.length}/${maxSlots} SLOTS]</span>`
            : "";
          const kidsHtml = kids.length
            ? `<ul class="ed-chip-sub">${
              // deno-lint-ignore no-explicit-any
              kids.map((k: any) => `<li class="ed-chip-node ed-chip-depth-1"><div class="ed-chip-row"><span class="ed-chip-name">${esc(String(k.name || k.id).replace(/_/g, " "))}</span><span class="ed-chip-meta">${esc(String(k.category || "CHROME").toUpperCase())} <b>-${Number(k.hl_cost ?? k.hl ?? 0)} HL</b></span></div></li>`).join("")
            }</ul>`
            : "";
          return `<li class="ed-chip-node"><div class="ed-chip-row"><span class="ed-chip-name">${esc(nm)}${slotsBadge}</span><span class="ed-chip-meta">${esc(String(cw.category || "CHROME").toUpperCase())} <b>-${Number(cw.hl_cost ?? cw.hl ?? 0)} HL</b></span></div>${kidsHtml}</li>`;
        })
        .join("")
    }</ul>`
    : '<p class="ed-sheet-empty">NO CHROME INSTALLED</p>';

  const skillEntries = Object.entries(skills).filter(([, v]) => Number(v) > 0).sort();
  const skillsHtml = skillEntries.length
    ? `<div class="ed-skill-grid">${
      skillEntries
        .map(([k, v]) => `<div class="ed-skill-row"><span>${esc(k.replace(/_/g, " "))}</span><b>${Number(v)}</b></div>`)
        .join("")
    }</div>`
    : '<p class="ed-sheet-empty">NO SKILLS ALLOCATED</p>';

  const bgNote = await getNote(String(obj.id), "background").catch(() => null);
  const bgText = String(
    bgNote?.text || cpr?.conceptNotes || cpr?.bg || cpr?.background || "",
  ).trim();
  const bgHtml = canEdit && bgText
    ? `<section class="ed-hud-panel ed-sheet-block char-section"><h2 class="char-sec-title">BACKGROUND</h2><p>${esc(bgText).replace(/\n/g, "<br>")}</p></section>`
    : "";

  const statusBtn = !approved && canEdit
    ? `<a class="jb-btn yl ed-cg-btn" href="/chargen">Open Chargen</a>`
    : (approved && user?.isStaff
      ? `<button type="button" class="jb-btn pk ed-cg-btn" id="ed-unapprove-btn" data-handle="${esc(name)}">Unapprove</button>`
      : "");

  const bodyHtml = `<section class="wrap" style="padding:20px 24px 60px">
    <div class="char-profile">
      <div class="ed-sheet-banner">
        <div class="ed-sheet-banner-haz"></div>
        <div class="ed-sheet-banner-main">
          <div class="ed-sheet-id">
            <span class="ed-sheet-kicker">NETWATCH // RUNNER DOSSIER #${esc(obj.id)}</span>
            <div class="ed-sheet-handle">@${esc(name)}</div>
          </div>
          <div class="ed-sheet-badges">
            <span class="ed-badge ed-badge-role">${esc(role)}</span>
            ${ability ? `<span class="ed-badge ed-badge-rank">${esc(ability)} // RANK ${rank}</span>` : ""}
            <span class="ed-badge ${approved ? "ed-badge-ok" : "ed-badge-warn"}">${approved ? "APPROVED" : "IN CHARGEN"}</span>
            ${statusBtn}
          </div>
        </div>
      </div>
      <div class="char-profile-cols">
        <div class="char-profile-left">
          <div class="char-portrait" id="char-portrait">${portraitHtml}</div>
          ${
    canEdit
      ? `<div class="char-portrait-ctl" data-portrait-handle="${esc(name)}">
            <div class="char-portrait-btns">
              <button type="button" class="ednav-btn" id="ed-av-upload">Upload Image</button>
              <button type="button" class="ednav-btn" id="ed-av-toggle">Set URL</button>
              <button type="button" class="ednav-btn ghost" id="ed-av-clr">Clear</button>
            </div>
            <input type="file" id="ed-av-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
            <div class="char-portrait-url" id="ed-av-box" hidden>
              <input type="text" id="ed-av-in" placeholder="https://..." value="${esc(avatar)}">
              <button type="button" class="ednav-btn" id="ed-av-go">Apply</button>
            </div>
            <p class="char-portrait-msg" id="ed-av-msg" aria-live="polite"></p>
          </div>`
      : ""
  }
          <div class="ed-hud-panel ed-sheet-vitals">
            <div class="ed-sheet-panel-hdr">// VITALS &amp; TELEMETRY</div>
            <div class="ed-meter">
              <div class="ed-meter-top"><span>HP // ${woundState}</span><b>${hp} / ${maxHp}</b></div>
              <div class="ed-meter-track"><div class="ed-meter-fill ed-meter-hp" style="width:${hpPct}%"></div></div>
            </div>
            <div class="ed-meter">
              <div class="ed-meter-top"><span>HUMANITY // HL ${hl}</span><b>${hum} / ${baseHum}</b></div>
              <div class="ed-meter-track"><div class="ed-meter-fill ed-meter-hum" style="width:${humPct}%"></div></div>
            </div>
            <div class="char-stat-list">
              <div class="char-stat-row"><b>EMP</b><span>${effEmp}${effEmp !== baseEmp ? ` / ${baseEmp}` : ""}</span></div>
              <div class="char-stat-row"><b>ARMOR SP</b><span>Body ${bodySp} · Head ${headSp}</span></div>
              <div class="char-stat-row"><b>LUCK</b><span>${Number(stats.LUCK ?? stats.luck ?? 0)}</span></div>
              <div class="char-stat-row"><b>DEATH SAVE</b><span>&lt; ${bodyVal}</span></div>
              <div class="char-stat-row"><b>EDDIES</b><span class="y">${eb.toLocaleString("en-US")} eb</span></div>
              <div class="char-stat-row"><b>LIFESTYLE</b><span>${esc(cpr?.lifestyle || "Kibble")}</span></div>
              <div class="char-stat-row"><b>HOUSING</b><span>${esc(cpr?.housing || "Cargo Container")}</span></div>
            </div>
          </div>
        </div>
        <div class="char-profile-right">
          <section class="ed-hud-panel ed-sheet-block"><h2 class="char-sec-title">CORE ATTRIBUTES</h2><div class="ed-stat-grid">${statsHtml}</div></section>
          <div class="ed-sheet-loadout">
            <section class="ed-hud-panel ed-sheet-block"><h2 class="char-sec-title">CYBERWARE</h2>${chromeHtml}</section>
            <section class="ed-hud-panel ed-sheet-block"><h2 class="char-sec-title">GEAR &amp; ARSENAL</h2>${gearHtml}</section>
          </div>
          <section class="ed-hud-panel ed-sheet-block"><h2 class="char-sec-title">SKILL MATRIX</h2>${skillsHtml}</section>
          ${bgHtml}
        </div>
      </div>
    </div>
  </section>`;

  return htmlRes(
    renderShell({
      title: `@${name}`,
      mode: "app",
      path: `/characters/${encodeURIComponent(name)}`,
      user,
      bodyHtml,
    }),
  );
}

export function renderPlayPage(user: FeUser | null): Response {
  if (!user) {
    return htmlRes(
      renderShell({
        title: "Play",
        mode: "app",
        path: "/play",
        user: null,
        bodyHtml: `<div class="jb-gate"><div class="jb-gin"><p class="jb-gtag">LINK // OFFLINE</p><h2>Jack in to play</h2><p>Connect with your Night City handle to enter the grid.</p><a class="jb-btn yl" href="/login?next=/play">Jack In</a></div></div>`,
      }),
    );
  }
  const cpr = user.raw.data?.cpr || {};
  const stats = cpr.stats || {};
  const baseEmp = Number(stats.EMP ?? stats.emp ?? 6);
  const hum = Number(cpr.hum ?? cpr.humanity ?? baseEmp * 10);
  const wsPort = Number(getConfig<number>("server.wsPort", 4202) ?? 4202);
  const charMeta = {
    handle: user.name,
    role: String(cpr.role || "Edgerunner"),
    ability: String(cpr.roleAbility || cpr.role_ability || "Interface"),
    rank: Number(cpr.roleRank ?? cpr.role_rank ?? 0),
    hp: Number(cpr.hp ?? 40),
    max_hp: Math.max(1, Number(cpr.maxHp ?? cpr.max_hp ?? 40)),
    eb: Number(cpr.eb ?? cpr.eddies ?? 0),
    emp: Math.floor(Math.max(0, hum) / 10),
    max_emp: baseEmp,
    avatar: user.avatar,
  };
  const deckBtn = user.approved && user.hasDeck
    ? `<a class="pl-deckb" id="pl-deckb" href="/deck"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 7h10v10H7zM10 10h4v4h-4zM9 7V3M15 7V3M9 21v-4M15 21v-4M7 9H3M7 15H3M21 9h-4M21 15h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg><span>Deck</span><b id="pl-deckn"></b></a>`
    : "";
  const sheetUrl = user.hasSheet
    ? `/characters/${encodeURIComponent(user.name)}`
    : "/chargen";

  const bodyHtml = `<section id="playview" aria-labelledby="pl-h" data-handle="${esc(user.name)}" data-ws-port="${wsPort}" data-char="${esc(JSON.stringify(charMeta))}" data-sheet-url="${esc(sheetUrl)}">
    <div class="wrap pl">
      <h1 class="jb-sr" id="pl-h">Play Edgerunners</h1>
      <div class="pl-grid" id="pl-app">
        <aside class="pl-left" id="pl-dl" aria-label="You and your channels">
          <div class="pl-dhead"><span>// You + channels</span><button type="button" class="pl-dx" aria-label="Close panel">Close</button></div>
          <div class="pl-card pl-me" id="pl-me"></div>
          <div class="pl-card pl-chans" role="navigation" aria-label="Channels"><div><div class="pl-chh"><h2 class="pl-h">Channels</h2><button type="button" class="pl-ched" id="pl-ched" aria-expanded="false">Edit</button></div><ul id="pl-chans"></ul></div></div>
          <div class="pl-card pl-mc" id="pl-mc"><div><h2 class="pl-h">Messages</h2><a href="/messages"><span>Mail</span><b class="z" id="pl-mail-cnt">0</b></a></div></div>
        </aside>
        <div class="pl-center">
          <div class="pl-crumb">
            <button type="button" class="pl-dbtn l" data-drawer="l" aria-controls="pl-dl" aria-expanded="false" aria-label="You, channels and messages"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 6h16M4 12h11M4 18h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg><b id="pl-dbl" hidden></b></button>
            <span class="pl-cl" id="pl-c1">Room</span><b aria-hidden="true">&rsaquo;</b><span class="pl-cn" id="pl-c2">Night City</span>
            <i aria-hidden="true" id="pl-ver">NC_FEED_04</i>
            ${deckBtn}
            <button type="button" class="pl-dbtn r" data-drawer="r" aria-controls="pl-dr" aria-expanded="false" aria-label="Who is here and exits"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.7 3 2.6 3 5.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg></button>
          </div>
          <div class="ar-strip" id="ar-strip" role="group" aria-label="Matrix AR status" hidden>
            <span class="ar-name" id="ar-name"></span>
            <span class="sig s4 ar-sig" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <span class="ar-node" id="ar-node"></span>
            <span class="ar-mailn" id="ar-mail" hidden></span>
            <span class="ar-state" id="ar-state">AGENT ONLINE</span>
            <button type="button" class="ar-off" id="ar-off">Unlink</button>
          </div>
          <section class="nr" id="nr" aria-label="Netrun" hidden></section>
          <div class="pl-feedwrap">
            <div class="pl-feed" id="pl-feed" role="log" aria-live="polite" aria-label="Game output" tabindex="0"></div>
            <div class="ar-hud" id="ar-hud" aria-hidden="true"><div class="ar-fx" id="ar-fx"></div><div class="ar-toasts" id="ar-toasts"></div></div>
            <button type="button" class="pl-latest" id="pl-latest" hidden>New messages</button>
          </div>
          <form class="pl-input" id="pl-form" autocomplete="off">
            <button type="button" class="pl-mode" id="pl-mode" aria-label="Input mode: say. Press to change.">SAY</button>
            <ul class="pl-ac" id="pl-ac" role="listbox" aria-label="Commands" hidden></ul>
            <label class="jb-sr" for="pl-in">Message</label>
            <textarea id="pl-in" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pl-ac" rows="1" maxlength="4000" placeholder="Say something to the room" spellcheck="true"></textarea>
            <button class="pl-send" type="submit" aria-label="Send"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M20 5v7a3 3 0 0 1-3 3H6m0 0 4-4m-4 4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg></button>
          </form>
          <div class="pl-keys" aria-hidden="true"><span><kbd>&crarr;</kbd>Send</span><span><kbd>Shift &crarr;</kbd>New line</span><span><kbd>&uarr;</kbd>Last</span><span><kbd>:</kbd>Pose</span><span><kbd>/</kbd>+cmd</span><span><kbd>!</kbd>Raw cmd</span><span><kbd>Esc</kbd>Clear</span></div>
        </div>
        <aside class="pl-right" id="pl-dr" aria-label="Who is here and exits">
          <div class="pl-dhead"><span>// Who is here</span><button type="button" class="pl-dx" aria-label="Close panel">Close</button></div>
          <div class="pl-card pl-loc" id="pl-loc"><div><span class="dist">Night City</span><span class="rn" id="pl-room-name">Connecting...</span><div class="row"><span class="pl-pill">AR</span><span class="pl-pill link" id="pl-ws-state">OFFLINE</span></div><span class="clk" id="pl-clk"></span></div></div>
          <div class="pl-card pl-here"><div><h2 class="pl-h">Here</h2><ul id="pl-here"></ul></div></div>
          <div class="pl-card pl-ex"><div><h2 class="pl-h">Exits</h2><div class="pl-exits" id="pl-exits"></div></div></div>
        </aside>
      </div>
    </div>
  </section>`;

  return htmlRes(
    renderShell({
      title: "Play",
      mode: "app",
      path: "/play",
      user,
      bodyHtml,
    }),
  );
}

export function renderDeckPage(user: FeUser | null): Response {
  if (!user) {
    return htmlRes(
      renderShell({
        title: "Cyberdeck",
        mode: "app",
        path: "/deck",
        user: null,
        bodyHtml: `<div class="jb-gate"><div class="jb-gin"><p class="jb-gtag">LINK // OFFLINE</p><h2>Jack in to open your cyberdeck</h2><a class="jb-btn yl" href="/login?next=/deck">Jack In</a></div></div>`,
      }),
    );
  }
  if (!user.approved) {
    return htmlRes(
      renderShell({
        title: "Cyberdeck",
        mode: "app",
        path: "/deck",
        user,
        bodyHtml: `<div class="jb-gate"><div class="jb-gin"><p class="jb-gtag">ACCESS // DENIED</p><h2>Character approval required</h2><p>Finish chargen and get approved before accessing a cyberdeck.</p><a class="jb-btn yl" href="/chargen">Open Chargen</a></div></div>`,
      }),
    );
  }
  if (!user.hasDeck) {
    return htmlRes(
      renderShell({
        title: "Cyberdeck",
        mode: "app",
        path: "/deck",
        user,
        bodyHtml: `<div class="jb-gate"><div class="jb-gin"><p class="jb-gtag">HARDWARE // MISSING</p><h2>No cyberdeck in inventory</h2><p>You need a cyberdeck in your inventory before you can load programs.</p><a class="jb-btn yl" href="/play">Back to Play</a></div></div>`,
      }),
    );
  }
  const cpr = user.raw.data?.cpr || {};
  const dk = cpr.deck || { quality: "standard", installed: [], stash: [] };
  const gear = Array.isArray(cpr.gear) ? cpr.gear : [];
  const invProgs = gear
    // deno-lint-ignore no-explicit-any
    .map((g: any, idx: number) => ({ idx, name: String(g.name || "") }))
    .filter((x: { idx: number; name: string }) => /^Program:\s*/i.test(x.name))
    .map((x: { idx: number; name: string }) => ({
      index: x.idx,
      name: x.name,
      prog: x.name.replace(/^Program:\s*/i, "").trim(),
    }));
  const charMeta = {
    handle: user.name,
    role: String(cpr.role || "Edgerunner"),
    rank: Number(cpr.roleRank ?? cpr.role_rank ?? 0),
    eb: Number(cpr.eb ?? cpr.eddies ?? 0),
    deck_quality: String(dk.quality || "standard"),
    deck_installed: Array.isArray(dk.installed) ? dk.installed : [],
    deck_stash: Array.isArray(dk.stash) ? dk.stash : [],
    deck_inv: invProgs,
  };
  const roleTag = esc(String(cpr.role || "EDGERUNNER").toUpperCase());
  const bodyHtml = `<section id="deckview" aria-labelledby="dk-title" data-handle="${esc(user.name)}" data-char="${esc(JSON.stringify(charMeta))}">
    <div class="wrap dk">
      <div class="jb-head">
        <div>
          <p class="jb-tag"><span>// ${roleTag}</span><b id="dk-state">READY</b></p>
          <h1 class="jb-title" id="dk-title">Cyberdeck</h1>
        </div>
        <div class="dk-tools"><span class="dk-eb" id="dk-eb"></span><a class="mg-toplay" href="/play"><span aria-hidden="true">&lsaquo;</span> Back to Play</a></div>
      </div>
      <div id="dk-app"></div>
    </div>
  </section>`;

  return htmlRes(
    renderShell({
      title: "Cyberdeck",
      mode: "app",
      path: "/deck",
      user,
      bodyHtml,
    }),
  );
}

export function renderChargenPage(user: FeUser | null): Response {
  if (!user) {
    return htmlRes(
      renderShell({
        title: "Chargen",
        mode: "app",
        path: "/chargen",
        user: null,
        bodyHtml: `<div class="jb-gate"><div class="jb-gin"><p class="jb-gtag">LINK // OFFLINE</p><h2>Jack in to build your runner</h2><a class="jb-btn yl" href="/login?next=/chargen">Jack In</a></div></div>`,
      }),
    );
  }
  const bodyHtml = `<section id="cgview" class="wrap" style="padding:20px 24px 60px" data-handle="${esc(user.name)}">
    <div class="jb-head">
      <div>
        <p class="jb-tag"><span>// CHARGEN</span><b id="cg-state">LOADING</b></p>
        <h1 class="jb-title">Runner Creation</h1>
      </div>
      <div class="dk-tools">
        <a class="mg-toplay yl" href="/characters/${encodeURIComponent(user.name)}"><span>View +sheet</span><span aria-hidden="true">&rsaquo;</span></a>
        <a class="mg-toplay" href="/play"><span aria-hidden="true">&lsaquo;</span><span>Back to Play</span></a>
      </div>
    </div>
    <div id="cg-app"><p class="ed-sheet-empty">Syncing with /api/v1/cpr/chargen...</p></div>
  </section>`;
  return htmlRes(
    renderShell({
      title: "Chargen",
      mode: "app",
      path: "/chargen",
      user,
      bodyHtml,
    }),
  );
}

export function renderMessagesPage(user: FeUser | null): Response {
  if (!user) {
    return htmlRes(
      renderShell({
        title: "Messages",
        mode: "app",
        path: "/messages",
        user: null,
        bodyHtml: `<div class="jb-gate"><div class="jb-gin"><p class="jb-gtag">LINK // OFFLINE</p><h2>Jack in to read messages</h2><a class="jb-btn yl" href="/login?next=/messages">Jack In</a></div></div>`,
      }),
    );
  }
  const bodyHtml = `<section id="msgview" aria-labelledby="mg-h" data-handle="${esc(user.name)}">
    <div class="wrap mg">
      <div class="jb-head">
        <div>
          <p class="jb-tag"><span>// COMMS</span><b id="mg-count">SYNCING</b></p>
          <h1 class="jb-title" id="mg-h">Messages</h1>
        </div>
        <div class="dk-tools">
          <button type="button" class="jb-btn yl" id="mg-new-btn">New Mail</button>
          <a class="mg-toplay" href="/play"><span aria-hidden="true">&lsaquo;</span> Back to Play</a>
        </div>
      </div>
      <div class="mg-grid" id="mg-app" style="display:grid;grid-template-columns:320px minmax(0,1fr);gap:16px;align-items:start">
        <aside class="ed-hud-panel" style="padding:12px">
          <div class="mg-tabs" style="display:flex;gap:6px;margin-bottom:10px">
            <button type="button" class="jb-btn yl" data-mg-folder="inbox" style="flex:1;padding:6px">Inbox</button>
            <button type="button" class="jb-btn" data-mg-folder="sent" style="flex:1;padding:6px">Sent</button>
          </div>
          <div id="mg-groups"></div>
        </aside>
        <div class="ed-hud-panel" id="mg-pane" style="padding:18px;min-height:360px">
          <p class="ed-sheet-empty">Select a conversation or click New Mail.</p>
        </div>
      </div>
    </div>
  </section>`;
  return htmlRes(
    renderShell({
      title: "Messages",
      mode: "app",
      path: "/messages",
      user,
      bodyHtml,
    }),
  );
}

export async function renderHelpPage(
  path: string,
  user: FeUser | null,
  url: URL,
): Promise<Response> {
  const allTopics = await helpRegistry.all();
  const visible = allTopics.filter((t) => {
    if (!t.name?.trim()) return false;
    if (!user?.isStaff && String(t.section || "").toLowerCase() === "admin") {
      return false;
    }
    return true;
  });

  const secCounts = new Map<string, number>();
  for (const t of visible) {
    const sec = String(t.section || "general").toLowerCase();
    secCounts.set(sec, (secCounts.get(sec) || 0) + 1);
  }
  const sortedSections = [...secCounts.keys()].sort((a, b) => a.localeCompare(b));

  const activeSec = (url.searchParams.get("section") || "").trim().toLowerCase();
  const q = (url.searchParams.get("q") || url.searchParams.get("search") || "").trim();
  const showAll = url.searchParams.get("all") === "1";

  const isTopicRoute = path !== "/help" && path.startsWith("/help/");
  const rawTopicName = isTopicRoute ? decodeURIComponent(path.slice("/help/".length)).trim() : "";
  const activeTopic = isTopicRoute
    ? (visible.find((t) => t.name.toLowerCase() === rawTopicName.toLowerCase()) ||
      await helpRegistry.lookup(rawTopicName))
    : null;
  const activeTopicAllowed = activeTopic &&
    (user?.isStaff || String(activeTopic.section || "").toLowerCase() !== "admin");
  const currentSec = activeTopicAllowed
    ? String(activeTopic.section || "general").toLowerCase()
    : activeSec;

  const helpSettings = await loadHelpSidebarSettings();
  const hiddenSecSet = new Set(helpSettings.hiddenSections);
  const sidebarSections = sortedSections.filter((sec) => !hiddenSecSet.has(sec));
  const pinnedTopicItems = helpSettings.pinnedTopics
    .map((name) =>
      visible.find((t) => t.name.toLowerCase() === name.toLowerCase())
    )
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const pinnedPortlet = pinnedTopicItems.length
    ? `<div class="portlet">
      <h3>PINNED</h3>
      <ul>
        ${
      pinnedTopicItems.map((t) => {
        const isCur = activeTopicAllowed &&
          t.name.toLowerCase() === activeTopic!.name.toLowerCase();
        return `<li><a class="ed-sb-link" href="/help/${
          encodeURIComponent(t.name)
        }"${isCur ? ' aria-current="page"' : ""}><span class="ed-sb-label">${
          esc(t.name)
        }</span></a></li>`;
      }).join("")
    }
      </ul>
    </div>`
    : "";

  const sidebarHtml = `${pinnedPortlet}<div class="portlet">
    <h3>SECTIONS</h3>
    <ul>
      <li><a class="ed-sb-link" href="/help?all=1"${
    showAll && !currentSec && !q && !isTopicRoute ? ' aria-current="page"' : ""
  }><span class="ed-sb-label">All Categories</span><span class="ed-sb-cnt">${sortedSections.length}</span></a></li>
      ${
    sidebarSections.map((sec) => {
      const cnt = secCounts.get(sec) || 0;
      const isCur = currentSec === sec;
      return `<li><a class="ed-sb-link" href="/help?section=${
        encodeURIComponent(sec)
      }"${isCur ? ' aria-current="page"' : ""}><span class="ed-sb-label">${
        esc(sec.toUpperCase())
      }</span><span class="ed-sb-cnt">${cnt}</span></a></li>`;
    }).join("")
  }
    </ul>
  </div>`;

  if (isTopicRoute) {
    const rawName = rawTopicName;
    const topic = activeTopic;
    if (!topic || !activeTopicAllowed) {
      return htmlRes(
        renderShell({
          title: "Help Topic Not Found",
          mode: "wiki",
          path,
          user,
          sidebarHtml,
          wikiTitle: "HELP // NOT FOUND",
          bodyHtml: `<div class="dp-section"><p>No help topic named <code>${esc(rawName)}</code> was found.</p><p><a class="ed-help-back" href="/help">&lsaquo; Back to Help Index</a></p></div>`,
        }),
        404,
      );
    }

    const sec = String(topic.section || "general").toUpperCase();
    const src = String(topic.source || "command").toUpperCase();
    const formattedContent = esc(topic.content || "").replace(
      /^([A-Z][A-Z0-9 /_-]{2,24}:?)$/gm,
      '<span class="ed-help-h">$1</span>',
    );
    const bodyHtml = `<article class="ed-help-article">
        <div class="ed-help-hud">
          <a class="ed-help-back" href="/help">&lsaquo; Help Index</a>
          <div class="ed-help-badges">
            <a class="ed-help-pill" href="/help?section=${encodeURIComponent(String(topic.section || "general").toLowerCase())}">SEC // ${esc(sec)}</a>
            <span class="ed-help-pill muted">SRC // ${esc(src)}</span>
          </div>
        </div>
        <div class="ed-help-frame">
          <pre class="ed-help-pre">${formattedContent}</pre>
        </div>
      </article>`;

    return htmlRes(
      renderShell({
        title: `${topic.name} — Help`,
        mode: "wiki",
        path,
        user,
        sidebarHtml,
        wikiTitle: topic.name,
        wikiEditHref: user?.isStaff
          ? `/admin/help/${encodeURIComponent(topic.name)}`
          : undefined,
        bodyHtml,
      }),
    );
  }

  let filtered = visible;
  if (activeSec) {
    filtered = filtered.filter((t) =>
      String(t.section || "general").toLowerCase() === activeSec
    );
  }
  if (q) {
    const ql = q.toLowerCase();
    filtered = filtered.filter((t) =>
      `${t.name} ${t.section} ${(t.tags || []).join(" ")} ${t.content || ""}`
        .toLowerCase()
        .includes(ql)
    );
  }
  filtered.sort((a, b) => a.name.localeCompare(b.name));

  const shownSections = showAll ? sortedSections : sidebarSections;

  const headerLabel = q
    ? `HELP // SEARCH: "${esc(q)}" (${filtered.length})`
    : activeSec
    ? `HELP // ${esc(activeSec.toUpperCase())} (${filtered.length})`
    : showAll
    ? `HELP // ALL CATEGORIES (${shownSections.length})`
    : `HELP // CATEGORIES (${shownSections.length})`;

  let bodyHtml = "";
  if (!activeSec && !q) {
    const bySec = new Map<string, typeof visible>();
    for (const t of visible) {
      const sec = String(t.section || "general").toLowerCase();
      if (!bySec.has(sec)) bySec.set(sec, []);
      bySec.get(sec)!.push(t);
    }
    const catCards = shownSections.map((sec) => {
      const list = (bySec.get(sec) || []).sort((a, b) => a.name.localeCompare(b.name));
      const preview = list.slice(0, 4).map((t) => t.name).join(", ");
      return `<a class="ed-help-cat" href="/help?section=${encodeURIComponent(sec)}">
        <div class="ed-help-cat-top">
          <span class="ed-help-cat-name">${esc(sec.toUpperCase())}</span>
          <span class="ed-help-cat-cnt">${list.length}</span>
        </div>
        <div class="ed-help-cat-prev">${esc(preview)}${list.length > 4 ? ", ..." : ""}</div>
      </a>`;
    }).join("");
    const toggleLink = showAll
      ? `<a class="ed-help-back" href="/help">&lsaquo; Selected Categories</a>`
      : sidebarSections.length < sortedSections.length
      ? `<a class="ed-help-back" href="/help?all=1">All Categories (${sortedSections.length}) &rsaquo;</a>`
      : "";
    bodyHtml = `<div class="dp-section">
      <div class="ed-help-hud ed-help-subhud">
        <div class="dp-sec-label">${headerLabel}</div>
        ${toggleLink}
      </div>
      ${
      catCards
        ? `<div class="ed-help-cats">${catCards}</div>`
        : `<p>No categories selected for display. <a href="/help?all=1">View all categories</a>.</p>`
    }
    </div>`;
  } else {
    const tilesHtml = filtered.length
      ? filtered.map((t) => {
        const secShort = String(t.section || "gen").toUpperCase();
        return `<a class="ed-help-tile" href="/help/${encodeURIComponent(t.name)}" title="${esc(t.name)} (${esc(secShort)})">
          <span class="ed-help-tname">${esc(t.name)}</span>
          ${!activeSec ? `<span class="ed-help-tsec">${esc(secShort)}</span>` : ""}
        </a>`;
      }).join("")
      : `<p>No matching help topics found. <a href="/help">Reset filter</a></p>`;

    bodyHtml = `<div class="dp-section">
      <div class="ed-help-hud ed-help-subhud">
        <a class="ed-help-back" href="/help">&lsaquo; All Categories</a>
        <div class="dp-sec-label">${headerLabel}</div>
      </div>
      <div class="ed-help-grid">${tilesHtml}</div>
    </div>`;
  }

  return htmlRes(
    renderShell({
      title: activeSec ? `Help: ${activeSec}` : "Help",
      mode: "wiki",
      path: "/help",
      user,
      sidebarHtml,
      wikiTitle: "NET // HELP DATABASE",
      wikiEditHref: user?.isStaff ? "/admin/help" : undefined,
      bodyHtml,
    }),
  );
}

export function renderJobsPage(user: FeUser | null): Response {
  if (!user) {
    return htmlRes(
      renderShell({
        title: "Requests",
        mode: "app",
        path: "/jobs",
        user,
        bodyHtml: `<div class="jb-gate"><div class="jb-gin"><p class="jb-gtag">LINK // OFFLINE</p><h2>Player Requests</h2><p>Jack in to submit and track your +requests.</p><a class="jb-btn yl" href="/login?next=/jobs">Jack In</a></div></div>`,
      }),
      401,
    );
  }
  const bodyHtml = `<section id="jobsview" class="wrap jb-wrap" data-handle="${esc(user.name)}" data-user-id="${esc(user.id)}">
    <div class="jb-head">
      <div>
        <p class="jb-tag"><span>// +REQUESTS</span><b id="jb-count">LIVE</b></p>
        <h1 class="jb-title">Requests</h1>
      </div>
      <div class="dk-tools"><a class="mg-toplay" href="/play"><span aria-hidden="true">&lsaquo;</span> Back to Play</a></div>
    </div>
    <div id="jb-app"><p class="ed-sheet-empty">Loading your requests...</p></div>
  </section>`;
  return htmlRes(
    renderShell({
      title: "Requests",
      mode: "app",
      path: "/jobs",
      user,
      bodyHtml,
    }),
  );
}
