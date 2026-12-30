import { join } from "@std/path";

export type MenuVisibility = "all" | "authed" | "guest" | "staff";

export interface PublicMenuItem {
  id: string;
  label: string;
  href: string;
  visibility: MenuVisibility;
  enabled: boolean;
}

export interface AdminMenuItem {
  id: string;
  label: string;
  href?: string;
  enabled: boolean;
}

export type DropdownCondition = "all" | "unapproved" | "netrunner" | "staff";

export interface PublicDropdownItem {
  id: string;
  label: string;
  href: string;
  condition: DropdownCondition;
  enabled: boolean;
}

export interface AdminDropdownItem {
  id: string;
  label: string;
  href: string;
  enabled: boolean;
}

export interface FrontPageSettings {
  tag: string;
  title: string;
  subtitle: string;
  lede: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  showUplink: boolean;
  uplinkHost: string;
  uplinkPort: string;
  showTicker: boolean;
  tickerText: string;
}

export interface MenuSettings {
  publicMenu: PublicMenuItem[];
  adminMenu: AdminMenuItem[];
  publicUserMenu: PublicDropdownItem[];
  adminUserMenu: AdminDropdownItem[];
  frontPage: FrontPageSettings;
}

const MENU_SETTINGS_PATH = join(Deno.cwd(), "data", "menus.json");

export const DEFAULT_PUBLIC_MENU: PublicMenuItem[] = [
  { id: "datapool", label: "Data Pool", href: "/wiki", visibility: "all", enabled: true },
  { id: "characters", label: "Characters", href: "/characters", visibility: "all", enabled: true },
  { id: "play", label: "Play", href: "/play", visibility: "all", enabled: true },
  { id: "jackin", label: "Jack In", href: "/login", visibility: "guest", enabled: true },
];

export const DEFAULT_ADMIN_MENU: AdminMenuItem[] = [
  { id: "dashboard", label: "Dashboard", enabled: true },
  { id: "wiki", label: "Wiki", enabled: true },
  { id: "jobs", label: "Jobs", enabled: true },
  { id: "db", label: "Database", enabled: true },
  { id: "bbs", label: "Boards", enabled: true },
  { id: "map", label: "Map", enabled: true },
  { id: "settings", label: "Settings", enabled: true },
];

export const DEFAULT_PUBLIC_USER_MENU: PublicDropdownItem[] = [
  { id: "sheet", label: "My +sheet", href: "{sheet}", condition: "all", enabled: true },
  { id: "chargen", label: "Chargen", href: "/chargen", condition: "unapproved", enabled: true },
  { id: "cyberdeck", label: "Cyberdeck", href: "/deck", condition: "netrunner", enabled: true },
  { id: "messages", label: "Messages", href: "/messages", condition: "all", enabled: true },
  { id: "requests", label: "Requests", href: "/jobs", condition: "all", enabled: true },
  { id: "admin", label: "Admin", href: "/admin/", condition: "staff", enabled: true },
];

export const DEFAULT_ADMIN_USER_MENU: AdminDropdownItem[] = [
  { id: "home", label: "Public Home", href: "/", enabled: true },
  { id: "datapool", label: "Data Pool", href: "/wiki", enabled: true },
  { id: "play", label: "Play Grid", href: "/play", enabled: true },
  { id: "characters", label: "Characters", href: "/characters", enabled: true },
  { id: "sheet", label: "My +sheet", href: "{sheet}", enabled: true },
  { id: "messages", label: "Messages", href: "/messages", enabled: true },
  { id: "requests", label: "Requests", href: "/jobs", enabled: true },
  { id: "settings", label: "Menu Settings", href: "/admin/settings", enabled: true },
];

export const DEFAULT_FRONT_PAGE: FrontPageSettings = {
  tag: "NIGHT CITY // 2045 // CYBERPUNK RED",
  title: "EDGERUNNERS",
  subtitle: "STYLE OVER SUBSTANCE. ATTITUDE IS EVERYTHING. LIVE ON THE EDGE.",
  lede: "A Cyberpunk RED text roleplaying grid set in the Time of the Red. Wire into Night City through your browser or telnet client.",
  primaryCtaLabel: "Jack In Now",
  secondaryCtaLabel: "Read the Feed",
  secondaryCtaHref: "/wiki",
  showUplink: true,
  uplinkHost: "localhost",
  uplinkPort: "",
  showTicker: true,
  tickerText: "NIGHT CITY // 2045 // DATA POOL ONLINE // CHROME UP OR FLATLINE // URSAMU ENGINE // EDGERUNNERS // ",
};

function cloneDefaults(): MenuSettings {
  return {
    publicMenu: DEFAULT_PUBLIC_MENU.map((item) => ({ ...item })),
    adminMenu: DEFAULT_ADMIN_MENU.map((item) => ({ ...item })),
    publicUserMenu: DEFAULT_PUBLIC_USER_MENU.map((item) => ({ ...item })),
    adminUserMenu: DEFAULT_ADMIN_USER_MENU.map((item) => ({ ...item })),
    frontPage: { ...DEFAULT_FRONT_PAGE },
  };
}

let cachedSettings: MenuSettings = cloneDefaults();
let loadedOnce = false;

export function sanitizeMenuHref(raw: unknown, fallback = "/"): string {
  const s = String(raw ?? "").trim();
  if (!s) return fallback;
  if (s === "{sheet}") return "{sheet}";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return fallback;
}

function sanitizeDropdownCondition(raw: unknown): DropdownCondition {
  const s = String(raw ?? "").trim();
  if (s === "unapproved" || s === "netrunner" || s === "staff") return s;
  return "all";
}

function sanitizeVisibility(raw: unknown): MenuVisibility {
  const s = String(raw ?? "").trim();
  if (s === "authed" || s === "guest" || s === "staff") return s;
  return "all";
}

function sanitizeId(raw: unknown, idx: number, prefix: string): string {
  const clean = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean || `${prefix}-${idx + 1}`;
}

export function normalizeMenuSettings(raw: unknown): MenuSettings {
  const data = (raw && typeof raw === "object") ? raw as Record<string, unknown> : {};
  const rawPub = Array.isArray(data.publicMenu) ? data.publicMenu : null;
  const rawAdm = Array.isArray(data.adminMenu) ? data.adminMenu : null;

  const publicMenu: PublicMenuItem[] = rawPub
    ? rawPub
      .map((entry, idx) => {
        const item = (entry && typeof entry === "object") ? entry as Record<string, unknown> : {};
        const label = String(item.label ?? "").trim().slice(0, 60);
        const href = sanitizeMenuHref(item.href, "");
        if (!label || !href) return null;
        return {
          id: sanitizeId(item.id, idx, "pub"),
          label,
          href,
          visibility: sanitizeVisibility(item.visibility),
          enabled: item.enabled !== false,
        };
      })
      .filter((x): x is PublicMenuItem => x !== null)
    : DEFAULT_PUBLIC_MENU.map((item) => ({ ...item }));

  const adminMenu: AdminMenuItem[] = rawAdm
    ? rawAdm
      .map((entry, idx) => {
        const item = (entry && typeof entry === "object") ? entry as Record<string, unknown> : {};
        const id = sanitizeId(item.id, idx, "adm");
        const label = String(item.label ?? "").trim().slice(0, 60);
        if (!label) return null;
        const href = item.href ? sanitizeMenuHref(item.href, "") : "";
        return {
          id,
          label,
          ...(href ? { href } : {}),
          enabled: id === "settings" ? true : item.enabled !== false,
        };
      })
      .filter((x): x is AdminMenuItem => x !== null)
    : DEFAULT_ADMIN_MENU.map((item) => ({ ...item }));

  const rawFp = (data.frontPage && typeof data.frontPage === "object")
    ? data.frontPage as Record<string, unknown>
    : {};
  const strOr = (val: unknown, fb: string, max = 300) => {
    const s = typeof val === "string" ? val.trim() : "";
    return s ? s.slice(0, max) : fb;
  };
  const frontPage: FrontPageSettings = {
    tag: strOr(rawFp.tag, DEFAULT_FRONT_PAGE.tag, 120),
    title: strOr(rawFp.title, DEFAULT_FRONT_PAGE.title, 80),
    subtitle: strOr(rawFp.subtitle, DEFAULT_FRONT_PAGE.subtitle, 200),
    lede: strOr(rawFp.lede, DEFAULT_FRONT_PAGE.lede, 500),
    primaryCtaLabel: strOr(rawFp.primaryCtaLabel, DEFAULT_FRONT_PAGE.primaryCtaLabel, 50),
    secondaryCtaLabel: strOr(rawFp.secondaryCtaLabel, DEFAULT_FRONT_PAGE.secondaryCtaLabel, 50),
    secondaryCtaHref: sanitizeMenuHref(rawFp.secondaryCtaHref, DEFAULT_FRONT_PAGE.secondaryCtaHref),
    showUplink: rawFp.showUplink !== false,
    uplinkHost: strOr(rawFp.uplinkHost, DEFAULT_FRONT_PAGE.uplinkHost, 120),
    uplinkPort: typeof rawFp.uplinkPort === "string" ? rawFp.uplinkPort.trim().slice(0, 16) : "",
    showTicker: rawFp.showTicker !== false,
    tickerText: strOr(rawFp.tickerText, DEFAULT_FRONT_PAGE.tickerText, 400),
  };

  const rawPubDrop = Array.isArray(data.publicUserMenu) ? data.publicUserMenu : null;
  const rawAdmDrop = Array.isArray(data.adminUserMenu) ? data.adminUserMenu : null;

  const publicUserMenu: PublicDropdownItem[] = rawPubDrop
    ? rawPubDrop
      .map((entry, idx) => {
        const item = (entry && typeof entry === "object") ? entry as Record<string, unknown> : {};
        const label = String(item.label ?? "").trim().slice(0, 60);
        const href = sanitizeMenuHref(item.href, "");
        if (!label || !href) return null;
        return {
          id: sanitizeId(item.id, idx, "pdrop"),
          label,
          href,
          condition: sanitizeDropdownCondition(item.condition),
          enabled: item.enabled !== false,
        };
      })
      .filter((x): x is PublicDropdownItem => x !== null)
    : DEFAULT_PUBLIC_USER_MENU.map((item) => ({ ...item }));

  const adminUserMenu: AdminDropdownItem[] = rawAdmDrop
    ? rawAdmDrop
      .map((entry, idx) => {
        const item = (entry && typeof entry === "object") ? entry as Record<string, unknown> : {};
        const label = String(item.label ?? "").trim().slice(0, 60);
        const href = sanitizeMenuHref(item.href, "");
        if (!label || !href) return null;
        return {
          id: sanitizeId(item.id, idx, "adrop"),
          label,
          href,
          enabled: item.enabled !== false,
        };
      })
      .filter((x): x is AdminDropdownItem => x !== null)
    : DEFAULT_ADMIN_USER_MENU.map((item) => ({ ...item }));

  return { publicMenu, adminMenu, publicUserMenu, adminUserMenu, frontPage };
}

export async function loadMenuSettings(): Promise<MenuSettings> {
  try {
    const raw = await Deno.readTextFile(MENU_SETTINGS_PATH);
    cachedSettings = normalizeMenuSettings(JSON.parse(raw));
  } catch {
    cachedSettings = cloneDefaults();
  }
  loadedOnce = true;
  return cachedSettings;
}

export async function ensureMenuSettingsLoaded(): Promise<MenuSettings> {
  if (!loadedOnce) return await loadMenuSettings();
  return cachedSettings;
}

export function getCachedMenuSettings(): MenuSettings {
  return cachedSettings;
}

export async function saveMenuSettings(raw: unknown): Promise<MenuSettings> {
  const next = normalizeMenuSettings(raw);
  await Deno.mkdir(join(Deno.cwd(), "data"), { recursive: true });
  await Deno.writeTextFile(MENU_SETTINGS_PATH, JSON.stringify(next, null, 2));
  cachedSettings = next;
  loadedOnce = true;
  return next;
}
