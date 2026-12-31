import { join } from "@std/path";
import { dbojs } from "@ursamu/mush";
import { jobHooks, jobs } from "@ursamu/jobs";
import { helpRegistry } from "jsr:@ursamu/help@^1.2.1";
import { hasDeckInCpr, isApprovedCpr, isSafeAvatarUrl, resolveFeUser } from "./auth.ts";
import {
  loadDataPoolSettings,
  loadHelpSidebarSettings,
  loadWikiEntries,
  saveDataPoolSettings,
  saveHelpSidebarSettings,
} from "./pages.ts";
import {
  DEFAULT_ADMIN_MENU,
  DEFAULT_ADMIN_USER_MENU,
  DEFAULT_FRONT_PAGE,
  DEFAULT_PUBLIC_MENU,
  DEFAULT_PUBLIC_USER_MENU,
  loadMenuSettings,
  saveMenuSettings,
} from "./menus.ts";

const PRICE_TO_EB: Record<string, number> = {
  cheap: 10,
  everyday: 50,
  costly: 100,
  premium: 500,
  expensive: 1000,
  very_expensive: 5000,
  luxury: 10000,
  super_luxury: 50000,
};

function priceToEB(cat: string): number {
  return PRICE_TO_EB[String(cat || "").toLowerCase()] ?? 0;
}

function normSlug(s: string): string {
  return String(s || "").toLowerCase().trim().replace(/[\s\-]+/g, "_");
}

async function cprFetch(
  req: Request,
  path: string,
  init: RequestInit = {},
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const u = new URL(req.url);
  const base = `${u.protocol}//127.0.0.1:${u.port || "4203"}`;
  const headers = new Headers(init.headers);
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  const auth = req.headers.get("authorization");
  if (auth) headers.set("authorization", auth);
  const cookie = req.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  const res = await fetch(`${base}${path}`, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "X-Content-Type-Options": "nosniff" },
  });
}

// deno-lint-ignore no-explicit-any
async function findPlayerByHandle(handle: string): Promise<any | null> {
  const all = await dbojs.query({});
  const lower = handle.trim().toLowerCase();
  for (const o of all) {
    if (
      String(o.flags || "").toLowerCase().includes("player") &&
      String(o.data?.name || "").toLowerCase() === lower
    ) {
      return o;
    }
  }
  return null;
}

const DECK_CATALOG: Record<
  string,
  { name: string; cat: string; slots: number; eb: number; detail: string }
> = {
  eraser: { name: "Eraser", cat: "boost", slots: 1, eb: 20, detail: "+2 Cloak" },
  seeya: { name: "See Ya", cat: "boost", slots: 1, eb: 20, detail: "+2 Pathfinder" },
  speedy: { name: "Speedy Gonzalvez", cat: "boost", slots: 1, eb: 100, detail: "+2 Speed" },
  worm: { name: "Worm", cat: "boost", slots: 1, eb: 50, detail: "+2 Backdoor" },
  armor: { name: "Armor", cat: "def", slots: 1, eb: 50, detail: "-4 ICE dmg" },
  flak: { name: "Flak", cat: "def", slots: 1, eb: 50, detail: "Non-Black ATK -> 0" },
  shield: { name: "Shield", cat: "def", slots: 1, eb: 20, detail: "Soaks 1st hit" },
  banhammer: { name: "Banhammer", cat: "atk", slots: 1, eb: 50, detail: "3d6 vs non-Black" },
  sword: { name: "Sword", cat: "atk", slots: 1, eb: 50, detail: "3d6 vs Black ICE" },
  deckkrash: { name: "DeckKRASH", cat: "atk", slots: 1, eb: 100, detail: "Forced Jack Out" },
  hellbolt: { name: "Hellbolt", cat: "atk", slots: 1, eb: 100, detail: "2d6 meat dmg" },
  vrizzbolt: { name: "Vrizzbolt", cat: "atk", slots: 1, eb: 50, detail: "1d6 + -1 ACT" },
  asp: { name: "Asp", cat: "black", slots: 2, eb: 100, detail: "Destroys program" },
  hellhound: { name: "Hellhound", cat: "black", slots: 2, eb: 500, detail: "2d6 + ignite" },
  backup: { name: "Backup Drive", cat: "hw", slots: 2, eb: 100, detail: "Saves 1 program" },
  krash: { name: "KRASH Barrier", cat: "hw", slots: 2, eb: 100, detail: "No forced out" },
  insulated: { name: "Insulated Wiring", cat: "hw", slots: 1, eb: 100, detail: "Halves burn dmg" },
  standard: { name: "Standard", cat: "deck", slots: 7, eb: 500, detail: "7 slots" },
  excellent: { name: "Excellent", cat: "deck", slots: 9, eb: 1000, detail: "9 slots" },
};

function normProgKey(raw: string): string {
  const clean = raw
    .replace(/^Program:\s*/i, "")
    .replace(/[_\s-]+/g, "")
    .toLowerCase();
  for (const [k, v] of Object.entries(DECK_CATALOG)) {
    if (k === clean || v.name.replace(/[_\s-]+/g, "").toLowerCase() === clean) {
      return k;
    }
  }
  return "";
}

function armorSlot(name: string, detail: string): "head" | "shield" | "body" {
  const ln = name.toLowerCase();
  const ld = detail.toLowerCase();
  if (ld.startsWith("head sp") || ln.includes("helmet")) return "head";
  if (ln.includes("shield") || ld.includes("cover")) return "shield";
  return "body";
}

const ROLE_KITS: Record<
  string,
  {
    chrome: { name: string; category: string; hl: number; parent?: string; slots?: number }[];
    gear: { name: string; kind: "weapon" | "armor" | "gear"; detail: string; costEb: number }[];
  }
> = {
  rockerboy: {
    chrome: [
      { name: "Cyberaudio Suite", category: "cyberaudio", hl: 7, slots: 3 },
      { name: "Audio Recorder", category: "cyberaudio", hl: 2, parent: "Cyberaudio Suite" },
      { name: "Chemskin", category: "fashionware", hl: 0 },
      { name: "Techhair", category: "fashionware", hl: 0 },
    ],
    gear: [
      { name: "Very Heavy Pistol", kind: "weapon", detail: "4d6, 8 rnds", costEb: 100 },
      { name: "Heavy Melee Weapon", kind: "weapon", detail: "3d6, ROF 2", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Electric Guitar", kind: "gear", detail: "Instrument", costEb: 500 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
  solo: {
    chrome: [
      { name: "Neural Link", category: "neuralware", hl: 7, slots: 5 },
      { name: "Sandevistan", category: "neuralware", hl: 7, parent: "Neural Link" },
      { name: "Biomonitor", category: "fashionware", hl: 0 },
    ],
    gear: [
      { name: "Assault Rifle", kind: "weapon", detail: "5d6, 25 rnds", costEb: 500 },
      { name: "Rifle Ammo x70", kind: "gear", detail: "70 Rounds", costEb: 70 },
      { name: "Very Heavy Pistol", kind: "weapon", detail: "4d6, 8 rnds", costEb: 100 },
      { name: "VH Pistol Ammo x30", kind: "gear", detail: "30 Rounds", costEb: 30 },
      { name: "Heavy Melee Weapon", kind: "weapon", detail: "3d6, ROF 2", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
  netrunner: {
    chrome: [
      { name: "Neural Link", category: "neuralware", hl: 7, slots: 5 },
      { name: "Interface Plugs", category: "neuralware", hl: 7, parent: "Neural Link" },
      { name: "Shift Tacts", category: "fashionware", hl: 0 },
    ],
    gear: [
      { name: "Very Heavy Pistol", kind: "weapon", detail: "4d6, 8 rnds", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Cyberdeck (7 Slots)", kind: "gear", detail: "7-Slot Deck", costEb: 500 },
      { name: "Virtuality Goggles", kind: "gear", detail: "NET AR Overlay", costEb: 100 },
      { name: "Program: Armor", kind: "gear", detail: "Defender +4 SP", costEb: 50 },
      { name: "Program: Sword", kind: "gear", detail: "Anti-Prog 3d6", costEb: 50 },
      { name: "Program: See Ya", kind: "gear", detail: "Booster +2 Pathfinder", costEb: 20 },
      { name: "Program: Worm", kind: "gear", detail: "Booster +2 Backdoor", costEb: 50 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
  tech: {
    chrome: [
      { name: "Cybereye", category: "cyberoptics", hl: 7, slots: 3 },
      { name: "MicroOptics", category: "cyberoptics", hl: 2, parent: "Cybereye" },
      { name: "Tool Hand", category: "cyberarm", hl: 3 },
      { name: "Skinwatch", category: "fashionware", hl: 0 },
    ],
    gear: [
      { name: "Shotgun", kind: "weapon", detail: "5d6, 4 rnds", costEb: 500 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Tech Bag", kind: "gear", detail: "+2 Tech Kit", costEb: 500 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
  medtech: {
    chrome: [
      { name: "Cybereye", category: "cyberoptics", hl: 7, slots: 3 },
      { name: "TeleOptics", category: "cyberoptics", hl: 3, parent: "Cybereye" },
      { name: "Nasal Filters", category: "internal", hl: 2 },
      { name: "Biomonitor", category: "fashionware", hl: 0 },
    ],
    gear: [
      { name: "Shotgun", kind: "weapon", detail: "5d6, 4 rnds", costEb: 500 },
      { name: "Bulletproof Shield", kind: "armor", detail: "10 HP Cover", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Medtech Bag", kind: "gear", detail: "+2 Medical Kit", costEb: 100 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
  media: {
    chrome: [
      { name: "Cyberaudio Suite", category: "cyberaudio", hl: 7, slots: 3 },
      { name: "Audio Recorder", category: "cyberaudio", hl: 2, parent: "Cyberaudio Suite" },
      { name: "Amplified Hearing", category: "cyberaudio", hl: 3, parent: "Cyberaudio Suite" },
    ],
    gear: [
      { name: "Heavy Pistol", kind: "weapon", detail: "3d6, 8 rnds", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Video Camera", kind: "gear", detail: "12hr Video", costEb: 100 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
  exec: {
    chrome: [
      { name: "Cyberaudio Suite", category: "cyberaudio", hl: 7, slots: 3 },
      { name: "Internal Agent", category: "cyberaudio", hl: 3, parent: "Cyberaudio Suite" },
      { name: "Toxin Binders", category: "internal", hl: 2 },
      { name: "Biomonitor", category: "fashionware", hl: 0 },
    ],
    gear: [
      { name: "Very Heavy Pistol", kind: "weapon", detail: "4d6, 8 rnds", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Businesswear Suit", kind: "gear", detail: "Corporate Suit", costEb: 500 },
    ],
  },
  lawman: {
    chrome: [
      { name: "Cyberaudio Suite", category: "cyberaudio", hl: 7, slots: 3 },
      { name: "Internal Agent", category: "cyberaudio", hl: 3, parent: "Cyberaudio Suite" },
      { name: "Hidden Holster", category: "external", hl: 7 },
      { name: "Subdermal Pocket", category: "external", hl: 3 },
    ],
    gear: [
      { name: "Assault Rifle", kind: "weapon", detail: "5d6, 25 rnds", costEb: 500 },
      { name: "Heavy Pistol", kind: "weapon", detail: "3d6, 8 rnds", costEb: 100 },
      { name: "Bulletproof Shield", kind: "armor", detail: "10 HP Cover", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Handcuffs", kind: "gear", detail: "BODY>10 Break", costEb: 50 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
  fixer: {
    chrome: [
      { name: "Cyberaudio Suite", category: "cyberaudio", hl: 7, slots: 3 },
      { name: "Internal Agent", category: "cyberaudio", hl: 3, parent: "Cyberaudio Suite" },
      { name: "Subdermal Pocket", category: "external", hl: 3 },
      { name: "Neural Link", category: "neuralware", hl: 7, slots: 5 },
      { name: "Interface Plugs", category: "neuralware", hl: 7, parent: "Neural Link" },
    ],
    gear: [
      { name: "Heavy Pistol", kind: "weapon", detail: "3d6, 8 rnds", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Bug Detector", kind: "gear", detail: "2m Sweep", costEb: 500 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
  nomad: {
    chrome: [
      { name: "Neural Link", category: "neuralware", hl: 7, slots: 5 },
      { name: "Interface Plugs", category: "neuralware", hl: 7, parent: "Neural Link" },
    ],
    gear: [
      { name: "Heavy Pistol", kind: "weapon", detail: "3d6, 8 rnds", costEb: 100 },
      { name: "Heavy Melee Weapon", kind: "weapon", detail: "3d6, ROF 2", costEb: 100 },
      { name: "Light Armorjack", kind: "armor", detail: "SP 11", costEb: 100 },
      { name: "Light Armorjack Helmet", kind: "armor", detail: "Head SP 11", costEb: 100 },
      { name: "Techtool", kind: "gear", detail: "Multi-Tool", costEb: 100 },
      { name: "Agent", kind: "gear", detail: "AI Smartphone", costEb: 100 },
      { name: "Streetwear Outfit", kind: "gear", detail: "Role Fashion Kit", costEb: 100 },
    ],
  },
};

async function clearKitThings(playerId: string): Promise<void> {
  const owned = await dbojs.query({ location: playerId });
  for (const o of owned) {
    if (
      String(o.flags || "").toLowerCase().includes("thing") &&
      o.data?.cprKit === true
    ) {
      await dbojs.delete({ id: o.id }).catch(() => {});
    }
  }
}

async function nextThingId(): Promise<string> {
  const all = await dbojs.query({});
  let maxId = 100;
  for (const o of all) {
    const n = Number(o.id);
    if (Number.isFinite(n) && n > maxId) maxId = n;
  }
  return String(maxId + 1);
}

const AVATAR_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

async function removeExistingAvatarFiles(charId: string): Promise<void> {
  const safeId = charId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId) return;
  const dir = join(Deno.cwd(), "public", "assets", "avatars");
  try {
    for await (const e of Deno.readDir(dir)) {
      if (e.isFile && e.name.startsWith(`${safeId}.`)) {
        await Deno.remove(join(dir, e.name)).catch(() => {});
      }
    }
  } catch { /* dir may not exist yet */ }
}

export async function edgerunnersApiHandler(
  req: Request,
  userId: string | null,
): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = req.method.toUpperCase();
  const feUser = await resolveFeUser(req, userId);

  if (method === "GET" && path === "/api/edgerunners/me") {
    if (!feUser) return json({ ok: false, user: null }, 401);
    return json({
      ok: true,
      user: {
        id: feUser.id,
        name: feUser.name,
        avatar: feUser.avatar,
        isStaff: feUser.isStaff,
        approved: feUser.approved,
        hasSheet: feUser.hasSheet,
        hasDeck: feUser.hasDeck,
        channels: Array.isArray(feUser.raw.data?.channels)
          ? feUser.raw.data.channels
          : [],
        cpr: feUser.raw.data?.cpr || null,
      },
    });
  }

  if (method === "GET" && path === "/api/edgerunners/menu-settings") {
    if (!feUser?.isStaff) {
      return json({ ok: false, msg: "Staff access required." }, 403);
    }
    const settings = await loadMenuSettings();
    return json({
      ok: true,
      settings,
      defaults: {
        publicMenu: DEFAULT_PUBLIC_MENU,
        adminMenu: DEFAULT_ADMIN_MENU,
        publicUserMenu: DEFAULT_PUBLIC_USER_MENU,
        adminUserMenu: DEFAULT_ADMIN_USER_MENU,
        frontPage: DEFAULT_FRONT_PAGE,
      },
    });
  }

  if (method === "GET" && path === "/api/edgerunners/datapool-settings") {
    if (!feUser?.isStaff) {
      return json({ ok: false, msg: "Staff access required." }, 403);
    }
    const settings = await loadDataPoolSettings();
    const entries = await loadWikiEntries(join(Deno.cwd(), "wiki"), feUser);
    const publicEntries = entries.filter(
      (e) => !e.draft && e.readLock === "public",
    );
    return json({
      ok: true,
      settings,
      pages: publicEntries.map((e) => ({
        slug: e.slug,
        title: e.title,
        section: e.section,
        featured: e.featured,
        draft: e.draft,
        readLock: e.readLock,
      })),
    });
  }

  if (method === "GET" && path === "/api/edgerunners/room") {
    if (!feUser) return json({ ok: false }, 401);
    const locId = String(feUser.raw.location || "1");
    const room = await dbojs.queryOne({ id: locId });
    const allInRoom = await dbojs.query({ location: locId });
    const formatIdleShort = (lastCmd: unknown): string => {
      if (typeof lastCmd !== "number" || Number.isNaN(lastCmd)) return "0s";
      const diff = Math.max(0, Math.floor((Date.now() - lastCmd) / 1000));
      if (diff < 60) return `${diff}s`;
      if (diff < 3600) return `${Math.floor(diff / 60)}m`;
      if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
      return `${Math.floor(diff / 86400)}d`;
    };
    const people: {
      id: string;
      dbref?: string;
      name: string;
      moniker: string;
      avatar: string;
      idle: string;
      connected: boolean;
    }[] = [];
    const exits: { id: string; name: string; alias: string }[] = [];
    for (const o of allInRoom) {
      const fl = String(o.flags || "").toLowerCase();
      const nm = String(o.data?.name || o.id);
      if (fl.includes("exit")) {
        const parts = nm.split(";");
        exits.push({
          id: o.id,
          name: parts[0].trim(),
          alias: (parts[1] || parts[0]).trim(),
        });
      } else if (fl.includes("player")) {
        const isConn = /\bconnected\b/.test(fl) || o.id === feUser.id;
        if (isConn) {
          const attrs = Array.isArray(o.data?.attributes) ? o.data.attributes : [];
          const monAttr = attrs.find((a: { name?: string }) =>
            String(a?.name || "").toUpperCase() === "MONIKER"
          );
          const moniker = String(o.data?.moniker || monAttr?.value || "").trim();
          people.push({
            id: o.id,
            ...(feUser.isStaff ? { dbref: `#${o.id}` } : {}),
            name: nm,
            moniker,
            avatar: String(o.data?.avatar || ""),
            idle: formatIdleShort(o.data?.lastCommand),
            connected: true,
          });
        }
      }
    }
    const cpr = feUser.raw.data?.cpr || {};
    const stats = cpr.stats || {};
    const baseEmp = Number(stats.empBase ?? stats.EMP ?? stats.emp ?? 6);
    const hl = cpr.humanityLoss != null ? Number(cpr.humanityLoss) : (cpr.hl != null ? Number(cpr.hl) : null);
    const humMax = Number(cpr.humanity?.max ?? Math.max(10, baseEmp * 10));
    const hum = hl != null
      ? Math.max(0, humMax - hl)
      : Number(cpr.humanity?.current ?? cpr.hum ?? humMax);
    const curEmp = Number.isFinite(Number(stats.emp)) && hl == null
      ? Number(stats.emp)
      : Math.floor(Math.max(0, hum) / 10);
    const hpObj = (cpr.hp && typeof cpr.hp === "object") ? cpr.hp : null;
    const maxHp = Math.max(1, Number(hpObj?.max ?? cpr.maxHp ?? cpr.max_hp ?? 40));
    const curHp = Math.max(0, Number(hpObj?.current ?? (typeof cpr.hp === "number" ? cpr.hp : maxHp)));
    const roleKey = String(cpr.role || "edgerunner").toLowerCase();
    const ROLE_ABILITY: Record<string, string> = {
      rockerboy: "Charismatic Impact",
      solo: "Combat Sense",
      netrunner: "Interface",
      tech: "Maker",
      medtech: "Medicine",
      media: "Credibility",
      exec: "Teamwork",
      lawman: "Backup",
      fixer: "Operator",
      nomad: "Moto",
    };
    return json({
      ok: true,
      avatars: await (async () => {
        const map: Record<string, string> = {};
        const allPlayers = await dbojs.query({ flags: /player/i });
        for (const p of allPlayers) {
          const av = String(p.data?.avatar || "").trim();
          const nm = String(p.data?.name || p.id || "").trim();
          if (av && nm) map[nm.toLowerCase()] = av;
        }
        return map;
      })(),
      room: {
        id: locId,
        name: String(room?.data?.name || `Room #${locId}`),
        area: String(room?.data?.area || room?.data?.zone || "Night City"),
        avatar: String(
          room?.data?.avatar ||
            room?.data?.image ||
            (room?.state as Record<string, unknown> | undefined)?.avatar ||
            (room?.state as Record<string, unknown> | undefined)?.image ||
            "",
        ),
        description: String(room?.description || room?.data?.description || ""),
      },
      people,
      exits,
      char: {
        handle: feUser.name,
        role: String(cpr.role || "Edgerunner"),
        ability: String(cpr.roleAbility || cpr.role_ability || ROLE_ABILITY[roleKey] || "Interface"),
        rank: Number(cpr.roleRank ?? cpr.role_rank ?? 0),
        hp: curHp,
        max_hp: maxHp,
        eb: Number(cpr.eurodollars ?? cpr.eb ?? cpr.eddies ?? 0),
        emp: curEmp,
        max_emp: baseEmp,
        avatar: feUser.avatar,
      },
    });
  }

  if (!feUser) {
    return json({ ok: false, msg: "Authentication required." }, 401);
  }

  // GET /api/edgerunners/look?target=<name> — player look card data
  if (method === "GET" && path === "/api/edgerunners/look") {
    const rawTarget = (url.searchParams.get("target") || "").trim();
    if (!rawTarget) return json({ ok: true, found: false });
    const q = rawTarget.toLowerCase();
    const locId = String(feUser.raw.location || "1");
    const allInRoom = await dbojs.query({ location: locId });
    const playersInRoom = allInRoom.filter((o) =>
      String(o.flags || "").toLowerCase().includes("player")
    );
    let target = (q === "me" || q === "self")
      ? feUser.raw
      : playersInRoom.find((p) =>
        String(p.data?.name || p.id).toLowerCase() === q
      );
    if (!target) {
      target = playersInRoom.find((p) =>
        String(p.data?.name || p.id).toLowerCase().startsWith(q)
      );
    }
    if (!target) return json({ ok: true, found: false });

    const invObjs = await dbojs.query({ location: String(target.id) });
    const worn: string[] = [];
    const equipped: string[] = [];
    const carried: string[] = [];
    const seen = new Set<string>();

    for (const item of invObjs) {
      const fl = String(item.flags || "").toLowerCase();
      if (fl.includes("player") || fl.includes("exit")) continue;
      const nm = String(item.data?.name || item.id).trim();
      if (!nm) continue;
      const key = nm.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const kind = String(item.data?.kind || item.data?.type || "").toLowerCase();
      const isWorn = Boolean(item.data?.worn) || fl.includes("worn") ||
        (Boolean(item.data?.equipped) && kind === "armor");
      const isEquipped = !isWorn && (Boolean(item.data?.equipped) || fl.includes("equipped") || fl.includes("wielded"));
      if (isWorn) worn.push(nm);
      else if (isEquipped) equipped.push(nm);
      else carried.push(nm);
    }

    const cprGear = Array.isArray(target.data?.cpr?.gear) ? target.data.cpr.gear : [];
    for (const g of cprGear) {
      const nm = String(g?.name || "").trim();
      if (!nm) continue;
      const key = nm.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const kind = String(g?.kind || "").toLowerCase();
      if (g?.equipped && kind === "armor") worn.push(nm);
      else if (g?.equipped) equipped.push(nm);
      else carried.push(nm);
    }

    return json({
      ok: true,
      found: true,
      player: {
        id: String(target.id),
        name: String(target.data?.name || target.id),
        role: String(target.data?.cpr?.role || "Edgerunner"),
        avatar: String(target.data?.avatar || ""),
        description: String(target.data?.description || "").trim(),
        worn,
        equipped,
        carried,
      },
    });
  }

  // DELETE /api/edgerunners/jobs/:id — staff-only job deletion
  if (method === "DELETE" && path.startsWith("/api/edgerunners/jobs/")) {
    if (!feUser.isStaff) {
      return json({ ok: false, error: "Staff privileges required." }, 403);
    }
    const idParam = decodeURIComponent(
      path.slice("/api/edgerunners/jobs/".length),
    ).trim();
    if (!idParam) return json({ ok: false, error: "Job ID required." }, 400);
    const num = /^\d+$/.test(idParam) ? Number(idParam) : NaN;
    const job = (!Number.isNaN(num) ? await jobs.queryOne({ number: num }) : null) ||
      await jobs.queryOne({ id: idParam });
    if (!job) return json({ ok: false, error: "Job not found." }, 404);
    await jobs.delete({ id: job.id });
    await jobHooks.emit("job:deleted", job);
    return json({ ok: true, deleted: true });
  }

  // POST /api/edgerunners/avatar/upload — multipart image upload (overwrites old image)
  if (method === "POST" && path === "/api/edgerunners/avatar/upload") {
    let fd: FormData;
    try {
      fd = await req.formData();
    } catch {
      return json({ ok: false, msg: "Invalid multipart form data." }, 400);
    }
    const handle = String(fd.get("handle") || feUser.name);
    const target = handle.toLowerCase() === feUser.name.toLowerCase()
      ? feUser.raw
      : (feUser.isStaff ? await findPlayerByHandle(handle) : null);
    if (!target) return json({ ok: false, msg: "Permission denied." }, 403);

    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return json({ ok: false, msg: "Image file required." }, 400);
    }
    if (file.size > 5 * 1024 * 1024) {
      return json({ ok: false, msg: "Image must be 5 MB or smaller." }, 400);
    }
    const ext = AVATAR_MIME_EXT[file.type.toLowerCase()];
    if (!ext) {
      return json(
        { ok: false, msg: "Only PNG, JPG, WEBP, or GIF images are allowed." },
        400,
      );
    }

    const safeId = String(target.id).replace(/[^a-zA-Z0-9_-]/g, "");
    const dir = join(Deno.cwd(), "public", "assets", "avatars");
    await Deno.mkdir(dir, { recursive: true });
    await removeExistingAvatarFiles(target.id);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const filename = `${safeId}.${ext}`;
    await Deno.writeFile(join(dir, filename), bytes);
    const avatar = `/assets/avatars/${filename}?v=${Date.now()}`;
    await dbojs.modify({ id: target.id }, "$set", { "data.avatar": avatar });
    return json({ ok: true, avatar });
  }

  // POST /api/edgerunners/wiki-image/upload — single feature image per wiki page (overwrites old image)
  if (method === "POST" && path === "/api/edgerunners/wiki-image/upload") {
    if (!feUser.isStaff) {
      return json({ ok: false, msg: "Staff privileges required." }, 403);
    }
    let fd: FormData;
    try {
      fd = await req.formData();
    } catch {
      return json({ ok: false, msg: "Invalid multipart form data." }, 400);
    }
    const rawSlug = String(fd.get("path") || fd.get("title") || "").trim()
      .replace(/^\/+|\/+$/g, "");
    const safeSlug = rawSlug.replace(/[^a-zA-Z0-9_-]+/g, "--")
      .replace(/^-+|-+$/g, "") || `wiki-${Date.now()}`;
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return json({ ok: false, msg: "Image file required." }, 400);
    }
    if (file.size > 5 * 1024 * 1024) {
      return json({ ok: false, msg: "Image must be 5 MB or smaller." }, 400);
    }
    const nameExtMatch = /\.(png|jpe?g|webp|gif)$/i.exec(file.name || "");
    const fallbackExt = nameExtMatch
      ? (nameExtMatch[1].toLowerCase() === "jpeg"
        ? "jpg"
        : nameExtMatch[1].toLowerCase())
      : "";
    const mime = file.type.toLowerCase();
    const ext = AVATAR_MIME_EXT[mime] ||
      (mime === "image/jpg" ? "jpg" : "") ||
      fallbackExt;
    if (!ext) {
      return json(
        { ok: false, msg: "Only PNG, JPG, WEBP, or GIF images are allowed." },
        400,
      );
    }
    const dir = join(Deno.cwd(), "public", "assets", "wiki");
    await Deno.mkdir(dir, { recursive: true });
    for await (const entry of Deno.readDir(dir)) {
      if (entry.isFile && entry.name.startsWith(`${safeSlug}.`)) {
        await Deno.remove(join(dir, entry.name)).catch(() => {});
      }
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const filename = `${safeSlug}.${ext}`;
    await Deno.writeFile(join(dir, filename), bytes);
    const url = `/assets/wiki/${filename}?v=${Date.now()}`;
    return json({ ok: true, url });
  }

  // GET /api/edgerunners/wiki-media — list inline wiki images
  if (method === "GET" && path === "/api/edgerunners/wiki-media") {
    if (!feUser.isStaff) {
      return json({ ok: false, msg: "Staff privileges required." }, 403);
    }
    const dir = join(Deno.cwd(), "public", "assets", "wiki", "inline");
    await Deno.mkdir(dir, { recursive: true });
    const items: { name: string; url: string; size: number; mtime: number }[] = [];
    for await (const entry of Deno.readDir(dir)) {
      if (!entry.isFile || entry.name.startsWith(".")) continue;
      const st = await Deno.stat(join(dir, entry.name)).catch(() => null);
      items.push({
        name: entry.name,
        url: `/assets/wiki/inline/${encodeURIComponent(entry.name)}`,
        size: st?.size ?? 0,
        mtime: st?.mtime?.getTime() ?? 0,
      });
    }
    items.sort((a, b) => b.mtime - a.mtime);
    return json({ ok: true, items });
  }

  // POST /api/edgerunners/wiki-media/upload — upload inline wiki image
  if (method === "POST" && path === "/api/edgerunners/wiki-media/upload") {
    if (!feUser.isStaff) {
      return json({ ok: false, msg: "Staff privileges required." }, 403);
    }
    let fd: FormData;
    try {
      fd = await req.formData();
    } catch {
      return json({ ok: false, msg: "Invalid multipart form data." }, 400);
    }
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return json({ ok: false, msg: "Image file required." }, 400);
    }
    if (file.size > 5 * 1024 * 1024) {
      return json({ ok: false, msg: "Image must be 5 MB or smaller." }, 400);
    }
    const nameExtMatch = /\.(png|jpe?g|webp|gif)$/i.exec(file.name || "");
    const fallbackExt = nameExtMatch
      ? (nameExtMatch[1].toLowerCase() === "jpeg"
        ? "jpg"
        : nameExtMatch[1].toLowerCase())
      : "";
    const mime = file.type.toLowerCase();
    const ext = AVATAR_MIME_EXT[mime] ||
      (mime === "image/jpg" ? "jpg" : "") ||
      fallbackExt;
    if (!ext) {
      return json(
        { ok: false, msg: "Only PNG, JPG, WEBP, or GIF images are allowed." },
        400,
      );
    }
    const stem = (file.name || "image")
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "image";
    const filename = `${stem}-${Date.now()}.${ext}`;
    const dir = join(Deno.cwd(), "public", "assets", "wiki", "inline");
    await Deno.mkdir(dir, { recursive: true });
    const bytes = new Uint8Array(await file.arrayBuffer());
    await Deno.writeFile(join(dir, filename), bytes);
    const url = `/assets/wiki/inline/${encodeURIComponent(filename)}`;
    return json({ ok: true, item: { name: filename, url, size: bytes.length } });
  }

  // DELETE /api/edgerunners/wiki-media/:name — delete inline wiki image from storage
  if (method === "DELETE" && path.startsWith("/api/edgerunners/wiki-media/")) {
    if (!feUser.isStaff) {
      return json({ ok: false, msg: "Staff privileges required." }, 403);
    }
    const rawName = decodeURIComponent(
      path.slice("/api/edgerunners/wiki-media/".length),
    ).trim();
    if (!rawName || rawName.includes("/") || rawName.includes("\\") || rawName.includes("..")) {
      return json({ ok: false, msg: "Invalid filename." }, 400);
    }
    const target = join(Deno.cwd(), "public", "assets", "wiki", "inline", rawName);
    try {
      await Deno.remove(target);
      return json({ ok: true, deleted: true });
    } catch {
      return json({ ok: false, msg: "Image not found." }, 404);
    }
  }

  // deno-lint-ignore no-explicit-any
  let body: any = {};
  if (method === "POST") {
    try {
      body = await req.json();
    } catch {
      body = {};
    }
  }

  // POST /api/edgerunners/gear — arm/wear/stow/remove gear item
  if (method === "POST" && path === "/api/edgerunners/gear") {
    const handle = String(body.handle || feUser.name);
    const target = handle.toLowerCase() === feUser.name.toLowerCase()
      ? feUser.raw
      : (feUser.isStaff ? await findPlayerByHandle(handle) : null);
    if (!target) return json({ ok: false, msg: "Permission denied." }, 403);
    const thingId = body.thingId ? String(body.thingId) : "";
    if (thingId) {
      const thing = await dbojs.queryOne({ id: thingId });
      if (!thing || String(thing.location) !== String(target.id)) {
        return json({ ok: false, msg: "Item not found in inventory." }, 404);
      }
      const nextEq = body.action === "equip";
      await dbojs.modify({ id: thing.id }, "$set", {
        "data.equipped": nextEq,
      });
      return json({ ok: true, equipped: nextEq });
    }
    const cpr = target.data?.cpr;
    if (!cpr || !Array.isArray(cpr.gear)) {
      return json({ ok: false, msg: "No gear found." }, 400);
    }
    const idx = Number(body.index);
    const equip = body.action === "equip";
    const item = cpr.gear[idx];
    if (!item) return json({ ok: false, msg: "Invalid gear index." }, 400);
    const kind = String(item.kind || item.category || "").toLowerCase();
    if (kind !== "weapon" && kind !== "armor") {
      return json({ ok: false, msg: "Only weapons and armor can be armed or worn." }, 400);
    }
    if (equip && kind === "armor") {
      const slot = armorSlot(String(item.name || ""), String(item.detail || ""));
      for (let i = 0; i < cpr.gear.length; i++) {
        if (i === idx) continue;
        const o = cpr.gear[i];
        const okind = String(o.kind || o.category || "").toLowerCase();
        if (
          okind === "armor" &&
          o.equipped &&
          armorSlot(String(o.name || ""), String(o.detail || "")) === slot
        ) {
          o.equipped = false;
        }
      }
    }
    item.equipped = equip;
    await dbojs.modify({ id: target.id }, "$set", { "data.cpr": cpr });
    return json({ ok: true, equipped: equip });
  }

  // POST /api/edgerunners/unapprove — staff-only unapprove
  if (method === "POST" && path === "/api/edgerunners/unapprove") {
    if (!feUser.isStaff) {
      return json({ ok: false, msg: "Permission denied." }, 403);
    }
    const handle = String(body.handle || "");
    const target = await findPlayerByHandle(handle);
    if (!target || !target.data?.cpr) {
      return json({ ok: false, msg: "Character not found." }, 404);
    }
    const cpr = target.data.cpr;
    cpr.approved = false;
    cpr.status = "draft";
    await dbojs.modify({ id: target.id }, "$set", {
      "data.cpr": cpr,
      "data.approved": false,
    });
    return json({ ok: true, msg: `Unapproved ${target.data.name}.` });
  }

  // POST /api/edgerunners/avatar — update character portrait URL
  if (method === "POST" && path === "/api/edgerunners/avatar") {
    const handle = String(body.handle || feUser.name);
    const target = handle.toLowerCase() === feUser.name.toLowerCase()
      ? feUser.raw
      : (feUser.isStaff ? await findPlayerByHandle(handle) : null);
    if (!target) return json({ ok: false, msg: "Permission denied." }, 403);
    const avatar = String(body.avatar || "").trim();
    if (!isSafeAvatarUrl(avatar)) {
      return json({ ok: false, msg: "Invalid avatar URL scheme." }, 400);
    }
    await removeExistingAvatarFiles(target.id);
    await dbojs.modify({ id: target.id }, "$set", { "data.avatar": avatar });
    return json({ ok: true, avatar });
  }

  // POST /api/edgerunners/deck — buy/install/eject/stash/unstash
  if (method === "POST" && path === "/api/edgerunners/deck") {
    const target = feUser.raw;
    const cpr = target.data?.cpr;
    if (!cpr || !isApprovedCpr(target) || !hasDeckInCpr(cpr)) {
      return json(
        { ok: false, msg: "Approved character with cyberdeck required." },
        403,
      );
    }
    const deck = cpr.deck || { quality: "standard", installed: [], stash: [] };
    deck.quality = deck.quality || "standard";
    deck.installed = Array.isArray(deck.installed) ? deck.installed : [];
    deck.stash = Array.isArray(deck.stash) ? deck.stash : [];
    cpr.gear = Array.isArray(cpr.gear) ? cpr.gear : [];

    const maxSlots = deck.quality === "excellent"
      ? 9
      : deck.quality === "poor"
      ? 5
      : 7;
    const usedSlots = deck.installed.reduce(
      (sum: number, id: string) => sum + (DECK_CATALOG[id]?.slots || 1),
      0,
    );
    const act = String(body.action || "");
    const rawItem = String(body.item || "");

    if (act === "buy") {
      const k = normProgKey(rawItem);
      const spec = DECK_CATALOG[k];
      if (!spec) return json({ ok: false, msg: "Unknown item." }, 400);
      const eb = Number(cpr.eb ?? cpr.eddies ?? 0);
      if (eb < spec.eb) {
        return json({ ok: false, msg: `Need ${spec.eb} eb.` }, 400);
      }
      if (spec.cat === "deck") {
        if (spec.slots <= maxSlots) {
          return json({ ok: false, msg: "Your deck is already that good." }, 400);
        }
        deck.quality = k;
      } else {
        deck.stash.push(k);
      }
      cpr.eb = eb - spec.eb;
      cpr.eddies = cpr.eb;
    } else if (act === "install") {
      const k = normProgKey(rawItem);
      const spec = DECK_CATALOG[k];
      if (!spec) return json({ ok: false, msg: "Unknown program." }, 400);
      const si = deck.stash.indexOf(k);
      if (si < 0) return json({ ok: false, msg: "Not in stash." }, 400);
      if (usedSlots + spec.slots > maxSlots) {
        return json({ ok: false, msg: "Not enough free slots." }, 400);
      }
      deck.stash.splice(si, 1);
      deck.installed.push(k);
    } else if (act === "eject") {
      const k = normProgKey(rawItem);
      const ii = deck.installed.indexOf(k);
      if (ii < 0) return json({ ok: false, msg: "Not installed." }, 400);
      deck.installed.splice(ii, 1);
      deck.stash.push(k);
    } else if (act === "stash") {
      const idx = Number(body.index);
      const g = cpr.gear[idx];
      if (!g) return json({ ok: false, msg: "Inventory item not found." }, 400);
      const k = normProgKey(String(g.name || ""));
      if (!k || DECK_CATALOG[k].cat === "deck") {
        return json({ ok: false, msg: "Not a cyberdeck program." }, 400);
      }
      cpr.gear.splice(idx, 1);
      deck.stash.push(k);
    } else if (act === "unstash") {
      const k = normProgKey(rawItem);
      const si = deck.stash.indexOf(k);
      if (si < 0) return json({ ok: false, msg: "Not in stash." }, 400);
      const spec = DECK_CATALOG[k];
      deck.stash.splice(si, 1);
      cpr.gear.push({
        name: `Program: ${spec.name}`,
        kind: "gear",
        detail: spec.detail,
        eb_cost: spec.eb,
        equipped: false,
      });
    } else {
      return json({ ok: false, msg: "Unknown deck action." }, 400);
    }

    cpr.deck = deck;
    await dbojs.modify({ id: target.id }, "$set", { "data.cpr": cpr });
    return json({ ok: true, deck, eb: cpr.eb ?? cpr.eddies ?? 0 });
  }

  // POST /api/edgerunners/menu-settings — staff-only Public & Admin menu settings
  if (method === "POST" && path === "/api/edgerunners/menu-settings") {
    if (!feUser.isStaff) {
      return json({ ok: false, msg: "Staff access required." }, 403);
    }
    const current = await loadMenuSettings();
    const settings = await saveMenuSettings({
      publicMenu: body.publicMenu ?? current.publicMenu,
      adminMenu: body.adminMenu ?? current.adminMenu,
      publicUserMenu: body.publicUserMenu ?? current.publicUserMenu,
      adminUserMenu: body.adminUserMenu ?? current.adminUserMenu,
      frontPage: body.frontPage ?? current.frontPage,
    });
    return json({ ok: true, settings });
  }

  // POST /api/edgerunners/datapool-settings — staff-only Data Pool hub settings
  if (method === "POST" && path === "/api/edgerunners/datapool-settings") {
    if (!feUser.isStaff) {
      return json({ ok: false, msg: "Staff access required." }, 403);
    }
    const priorityLabel =
      typeof body.priorityLabel === "string" && body.priorityLabel.trim()
        ? body.priorityLabel.trim()
        : "DATA POOL // PRIORITY SHARDS";
    const prioritySlugs = Array.isArray(body.prioritySlugs)
      ? body.prioritySlugs.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [];
    const hiddenSlugs = Array.isArray(body.hiddenSlugs)
      ? body.hiddenSlugs.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [];
    const hiddenSections = Array.isArray(body.hiddenSections)
      ? body.hiddenSections.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [];
    const categories = Array.isArray(body.categories)
      ? body.categories
        // deno-lint-ignore no-explicit-any
        .map((c: any) => ({
          id: String(c?.id || c?.name || "").trim(),
          name: String(c?.name || "").trim(),
          slugs: Array.isArray(c?.slugs)
            ? c.slugs.map((s: unknown) => String(s).trim()).filter(Boolean)
            : [],
        }))
        .filter((c: { id: string; name: string; slugs: string[] }) =>
          c.name.length > 0
        )
      : undefined;

    const next = {
      configured: true,
      priorityLabel,
      prioritySlugs,
      hiddenSlugs,
      hiddenSections,
      ...(categories ? { categories } : {}),
    };
    await saveDataPoolSettings(next);
    return json({ ok: true, settings: next });
  }

  if (method === "GET" && path === "/api/edgerunners/help-sidebar-settings") {
    if (!feUser?.isStaff) {
      return json({ ok: false, msg: "Staff access required." }, 403);
    }
    const settings = await loadHelpSidebarSettings();
    const allTopics = await helpRegistry.all();
    const visible = allTopics.filter((t) => Boolean(t.name?.trim()));
    const secCounts = new Map<string, number>();
    for (const t of visible) {
      const sec = String(t.section || "general").toLowerCase();
      secCounts.set(sec, (secCounts.get(sec) || 0) + 1);
    }
    const sections = [...secCounts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
    const topics = visible
      .map((t) => ({
        name: t.name,
        section: String(t.section || "general").toLowerCase(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return json({ ok: true, settings, sections, topics });
  }

  if (method === "POST" && path === "/api/edgerunners/help-sidebar-settings") {
    if (!feUser?.isStaff) {
      return json({ ok: false, msg: "Staff access required." }, 403);
    }
    // deno-lint-ignore no-explicit-any
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, msg: "Invalid JSON body." }, 400);
    }
    const hiddenSections = Array.isArray(body?.hiddenSections)
      ? [...new Set<string>(
        body.hiddenSections
          .map((s: unknown) => String(s).trim().toLowerCase())
          .filter(Boolean),
      )]
      : [];
    const pinnedTopics = Array.isArray(body?.pinnedTopics)
      ? [...new Set<string>(
        body.pinnedTopics
          .map((s: unknown) => String(s).trim())
          .filter(Boolean),
      )]
      : [];
    const next = { configured: true, hiddenSections, pinnedTopics };
    await saveHelpSidebarSettings(next);
    return json({ ok: true, settings: next });
  }

  // POST /api/edgerunners/chargen/apply-kit — issue Streetrat/Edgerunner cyberware + actual thing items
  if (method === "POST" && path === "/api/edgerunners/chargen/apply-kit") {
    const cpr = feUser.raw.data?.cpr;
    if (!cpr) return json({ ok: false, msg: "No active chargen draft." }, 400);
    const m = String(cpr.chargenMethod || "").toLowerCase();
    if (m !== "streetrat" && m !== "edgerunner") {
      return json({ ok: true, skipped: true });
    }
    const role = String(cpr.role || "solo").toLowerCase();
    const kit = ROLE_KITS[role];
    if (!kit) return json({ ok: false, msg: "No kit for role." }, 400);

    await clearKitThings(feUser.id);
    let nextIdNum = Number(await nextThingId());
    const spawnedGear: { id: string; name: string; kind: string; detail: string; costEb: number; equipped: boolean }[] = [];
    for (const item of kit.gear) {
      const id = String(nextIdNum++);
      await dbojs.create({
        id,
        flags: "thing",
        location: feUser.id,
        data: {
          name: item.name,
          description: `${item.detail} (${role} starting kit)`,
          cprKit: true,
          equipped: false,
          cpr: {
            name: item.name,
            kind: item.kind,
            detail: item.detail,
            costEb: item.costEb,
          },
        },
      });
      spawnedGear.push({
        id,
        name: item.name,
        kind: item.kind,
        detail: item.detail,
        costEb: item.costEb,
        equipped: false,
      });
    }

    const totalHl = kit.chrome.reduce((sum, c) => sum + c.hl, 0);
    const baseEmp = Number(cpr.stats?.empBase ?? cpr.stats?.emp ?? 5);
    const maxHum = Math.max(10, baseEmp * 10);
    const curHum = Math.max(0, maxHum - totalHl);
    cpr.cyberware = kit.chrome.map((c) => ({
      name: c.name,
      category: c.category,
      hl: c.hl,
      costEb: 0,
      kit: true,
      ...(c.parent ? { parent: c.parent, requiresFoundation: c.parent } : {}),
      ...(c.slots ? { slots: c.slots, optionSlots: c.slots } : {}),
    }));
    cpr.humanityLoss = totalHl;
    cpr.hl = totalHl;
    cpr.humanity = { current: curHum, max: maxHum };
    if (cpr.stats) cpr.stats.emp = Math.floor(curHum / 10);
    cpr.gear = spawnedGear;
    cpr.roleData = {
      ...(cpr.roleData || {}),
      startingGear: spawnedGear.map((g) => g.name.toLowerCase().replace(/ /g, "_")),
      kitGear: spawnedGear.map((g) => g.name.toLowerCase().replace(/ /g, "_")),
    };

    await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr": cpr });
    return json({ ok: true, chrome: cpr.cyberware, gear: spawnedGear });
  }

  // POST /api/edgerunners/chargen/chrome — install/remove chrome with eb + humanity deduction
  if (method === "POST" && path === "/api/edgerunners/chargen/chrome") {
    if (isApprovedCpr(feUser.raw)) {
      return json({ ok: false, error: "Character already approved." }, 409);
    }
    const cpr = feUser.raw.data?.cpr;
    if (!cpr) return json({ ok: false, error: "No active chargen draft." }, 400);
    const action = String(body.action || "install").toLowerCase();
    const value = String(body.value || "").trim();
    if (!value) return json({ ok: false, error: "Missing cyberware name." }, 400);

    const syncHumanity = (draft: Record<string, unknown>) => {
      const hl = Number(draft.humanityLoss ?? 0);
      const stats = (draft.stats || {}) as Record<string, unknown>;
      const empBase = Number(stats.empBase ?? stats.emp ?? 5);
      const maxHum = Math.max(10, empBase * 10);
      const curHum = Math.max(0, maxHum - hl);
      draft.hl = hl;
      draft.humanity = { current: curHum, max: maxHum };
    };

    const prevHl = Number(cpr.humanityLoss ?? cpr.hl ?? 0);
    if (cpr.chargenStage !== "cyberware" || cpr.humanityLoss == null) {
      await dbojs.modify({ id: feUser.id }, "$set", {
        "data.cpr.chargenStage": "cyberware",
        "data.cpr.humanityLoss": prevHl,
      });
    }

    if (action === "remove") {
      const before = Array.isArray(cpr.cyberware) ? cpr.cyberware : [];
      const res = await cprFetch(req, "/api/v1/cpr/chargen/set", {
        method: "POST",
        body: JSON.stringify({ field: "chrome", action: "remove", value }),
      });
      if (!res.ok) {
        return json({ ok: false, error: String(res.data?.error || "Remove failed.") }, 400);
      }
      const fresh = await dbojs.queryOne({ id: feUser.id });
      const next = { ...(fresh?.data?.cpr || {}) } as Record<string, unknown>;
      const afterList = Array.isArray(next.cyberware) ? next.cyberware : [];
      const afterIds = new Set(afterList.map((c: { id?: string }) => c.id));
      const refundEb = before
        .filter((c: { id?: string }) => c.id && !afterIds.has(c.id))
        .reduce((s: number, c: { costEb?: number }) => s + Number(c.costEb ?? 0), 0);
      next.eurodollars = Number(cpr.eurodollars ?? 0) + refundEb;
      syncHumanity(next);
      await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr": next });
      return json({ ok: true, draft: next, refundEb });
    }

    const catRes = await cprFetch(req, "/api/v1/cpr/chargen/options?topic=chrome");
    const items = Array.isArray(catRes.data?.items)
      ? (catRes.data.items as { name: string; priceCategory?: string }[])
      : [];
    const targetSlug = normSlug(value);
    const def = items.find((i) => normSlug(i.name) === targetSlug);
    if (!def) return json({ ok: false, error: `Unknown cyberware: ${value}` }, 400);
    const costEb = priceToEB(def.priceCategory || "");
    const eb = Number(cpr.eurodollars ?? 0);
    if (costEb > eb) {
      return json(
        { ok: false, error: `Not enough eddies (need ${costEb} eb, have ${eb} eb).` },
        400,
      );
    }

    const beforeIds = new Set(
      (Array.isArray(cpr.cyberware) ? cpr.cyberware : []).map((c: { id?: string }) => c.id),
    );
    const res = await cprFetch(req, "/api/v1/cpr/chargen/set", {
      method: "POST",
      body: JSON.stringify({ field: "chrome", action: "install", value }),
    });
    if (!res.ok) {
      return json({ ok: false, error: String(res.data?.error || "Install failed.") }, 400);
    }
    const fresh = await dbojs.queryOne({ id: feUser.id });
    const next = { ...(fresh?.data?.cpr || {}) } as Record<string, unknown>;
    const cyberware = (Array.isArray(next.cyberware) ? next.cyberware : []).map(
      (c: { id?: string }) => (c.id && !beforeIds.has(c.id) ? { ...c, costEb, kit: false } : c),
    );
    next.cyberware = cyberware;
    next.eurodollars = eb - costEb;
    syncHumanity(next);
    await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr": next });
    return json({ ok: true, draft: next, costEb });
  }

  // POST /api/edgerunners/chargen/reset-stage — reset chrome or gear stage and refund spent eb
  if (method === "POST" && path === "/api/edgerunners/chargen/reset-stage") {
    if (isApprovedCpr(feUser.raw)) {
      return json({ ok: false, error: "Character already approved." }, 409);
    }
    const cpr = feUser.raw.data?.cpr;
    if (!cpr) return json({ ok: false, error: "No active chargen draft." }, 400);
    const stage = String(body.stage || url.searchParams.get("stage") || "").toLowerCase();
    const m = String(cpr.chargenMethod || "").toLowerCase();
    const role = String(cpr.role || "solo").toLowerCase();
    const kit = (m === "streetrat" || m === "edgerunner") ? ROLE_KITS[role] : undefined;

    if (stage === "chrome") {
      const installed = Array.isArray(cpr.cyberware) ? cpr.cyberware : [];
      const refundEb = installed.reduce(
        (s: number, c: { costEb?: number }) => s + Number(c.costEb ?? 0),
        0,
      );
      const nextChrome = kit
        ? kit.chrome.map((c) => ({
            name: c.name,
            category: c.category,
            hl: c.hl,
            costEb: 0,
            kit: true,
            ...(c.parent ? { parent: c.parent, requiresFoundation: c.parent } : {}),
            ...(c.slots ? { slots: c.slots, optionSlots: c.slots } : {}),
          }))
        : [];
      const totalHl = nextChrome.reduce((s, c) => s + c.hl, 0);
      const baseEmp = Number(cpr.stats?.empBase ?? cpr.stats?.emp ?? 5);
      const maxHum = Math.max(10, baseEmp * 10);
      const curHum = Math.max(0, maxHum - totalHl);
      cpr.cyberware = nextChrome;
      cpr.humanityLoss = totalHl;
      cpr.hl = totalHl;
      cpr.subdermalArmorSp = 0;
      cpr.humanity = { current: curHum, max: maxHum };
      if (cpr.stats) cpr.stats.emp = Math.floor(curHum / 10);
      cpr.eurodollars = Number(cpr.eurodollars ?? 0) + refundEb;
      await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr": cpr });
      return json({ ok: true, stage: "chrome", refundEb, draft: cpr });
    }

    if (stage === "gear") {
      const loadout: string[] = Array.isArray(cpr.roleData?.startingGear)
        ? cpr.roleData.startingGear
        : [];
      const kitSlugs = new Set(
        kit ? kit.gear.map((g) => g.name.toLowerCase().replace(/ /g, "_")) : [],
      );
      const grRes = await cprFetch(req, "/api/v1/cpr/chargen/gear");
      const costMap = new Map<string, number>();
      for (
        const item of [
          ...(Array.isArray(grRes.data?.weapons) ? grRes.data.weapons : []),
          ...(Array.isArray(grRes.data?.armor) ? grRes.data.armor : []),
        ] as { name?: string; costEb?: number }[]
      ) {
        if (item.name) costMap.set(normSlug(item.name), Number(item.costEb ?? 0));
      }
      const refundEb = loadout
        .filter((slug) => !kitSlugs.has(slug))
        .reduce((s, slug) => s + (costMap.get(normSlug(slug)) ?? 0), 0);

      await clearKitThings(feUser.id);
      const spawnedGear: { id: string; name: string; kind: string; detail: string; costEb: number; equipped: boolean }[] = [];
      if (kit) {
        let nextIdNum = Number(await nextThingId());
        for (const item of kit.gear) {
          const id = String(nextIdNum++);
          await dbojs.create({
            id,
            flags: "thing",
            location: feUser.id,
            data: {
              name: item.name,
              description: `${item.detail} (${role} starting kit)`,
              cprKit: true,
              equipped: false,
              cpr: {
                name: item.name,
                kind: item.kind,
                detail: item.detail,
                costEb: item.costEb,
              },
            },
          });
          spawnedGear.push({
            id,
            name: item.name,
            kind: item.kind,
            detail: item.detail,
            costEb: item.costEb,
            equipped: false,
          });
        }
      }
      cpr.gear = spawnedGear;
      cpr.roleData = {
        ...(cpr.roleData || {}),
        startingGear: spawnedGear.map((g) => g.name.toLowerCase().replace(/ /g, "_")),
        kitGear: spawnedGear.map((g) => g.name.toLowerCase().replace(/ /g, "_")),
      };
      cpr.eurodollars = Number(cpr.eurodollars ?? 0) + refundEb;
      await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr": cpr });
      return json({ ok: true, stage: "gear", refundEb, draft: cpr });
    }

    return json({ ok: false, error: "Invalid stage (use chrome or gear)." }, 400);
  }

  // POST /api/edgerunners/chargen/lifepath — roll (replace by default, or append) or clear lifepath
  if (method === "POST" && path === "/api/edgerunners/chargen/lifepath") {
    if (isApprovedCpr(feUser.raw)) {
      return json({ ok: false, error: "Character already approved." }, 409);
    }
    const cpr = feUser.raw.data?.cpr;
    if (!cpr) return json({ ok: false, error: "No active chargen draft." }, 400);
    const action = String(body.action || "roll").toLowerCase();
    if (action === "clear") {
      cpr.lifepath = {};
      await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr": cpr });
      return json({ ok: true, lifepath: cpr.lifepath });
    }
    const stage = String(body.stage || "");
    const append = Boolean(body.append);
    if (!append) {
      if (stage === "lifepath_enemies") {
        await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr.lifepath.enemies": [] });
      } else if (stage === "lifepath_events") {
        await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr.lifepath.lifeEvents": [] });
      } else if (stage === "lifepath_role") {
        await dbojs.modify({ id: feUser.id }, "$set", { "data.cpr.lifepath.roleEvents": [] });
      }
    }
    const rollRes = await cprFetch(req, "/api/v1/cpr/chargen/roll", {
      method: "POST",
      body: JSON.stringify({ stage }),
    });
    if (!rollRes.ok) {
      return json({ ok: false, error: String(rollRes.data?.error || "Lifepath roll failed.") }, 400);
    }
    const fresh = await dbojs.queryOne({ id: feUser.id });
    const freshCpr = fresh?.data?.cpr as Record<string, unknown> | undefined;
    return json({ ok: true, lifepath: freshCpr?.lifepath || {} });
  }

  // POST /api/edgerunners/chargen/reset — wipe chargen draft + kit things so runner can restart
  if (method === "POST" && path === "/api/edgerunners/chargen/reset") {
    if (isApprovedCpr(feUser.raw) && !feUser.isStaff) {
      return json(
        { ok: false, msg: "Approved characters must be unapproved by staff before restarting chargen." },
        403,
      );
    }
    await clearKitThings(feUser.id);
    await dbojs.modify({ id: feUser.id }, "$unset", {
      "data.cpr": "",
      "state.cpr": "",
    });
    await dbojs.modify({ id: feUser.id }, "$set", {
      "data.approved": false,
    });
    return json({ ok: true, msg: "Chargen reset." });
  }

  return json({ ok: false, msg: "Not found" }, 404);
}
