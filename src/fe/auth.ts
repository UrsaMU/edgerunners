import { verifyToken } from "@ursamu/core";
import { dbojs } from "@ursamu/mush";

export interface FeUser {
  id: string;
  name: string;
  initials: string;
  avatar: string;
  isStaff: boolean;
  approved: boolean;
  hasSheet: boolean;
  hasDeck: boolean;
  // deno-lint-ignore no-explicit-any
  raw: any;
}

export function getCookie(req: Request, name: string): string {
  const hdr = req.headers.get("cookie") || "";
  for (const part of hdr.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return "";
}

export function extractToken(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return getCookie(req, "ed_token");
}

// deno-lint-ignore no-explicit-any
export function isStaffObj(obj: any): boolean {
  if (!obj) return false;
  const flags = String(obj.flags || "").toLowerCase();
  return (
    flags.includes("wizard") ||
    flags.includes("admin") ||
    flags.includes("superuser") ||
    flags.includes("royalty")
  );
}

// deno-lint-ignore no-explicit-any
export function hasDeckInCpr(cpr: any): boolean {
  if (!cpr) return false;
  const gear = Array.isArray(cpr.gear) ? cpr.gear : [];
  for (const g of gear) {
    const nm = String(g?.name || g?.id || "");
    const cat = String(g?.category || g?.kind || "").toLowerCase();
    if (cat === "deck" || /\bcyberdeck\b/i.test(nm)) return true;
  }
  if (cpr.deck && cpr.deck.quality) return true;
  return false;
}

// deno-lint-ignore no-explicit-any
export function isApprovedCpr(obj: any): boolean {
  const cpr = obj?.data?.cpr;
  if (!cpr) return false;
  if (cpr.approved === true || cpr.approved === 1) return true;
  if (cpr.chargenComplete === true) return true;
  if (cpr.status === "approved" || cpr.chargenStatus === "approved") return true;
  if (obj?.data?.approved === true) return true;
  return false;
}

export async function resolveFeUser(
  req: Request,
  userId?: string | null,
): Promise<FeUser | null> {
  let uid = userId || "";
  if (!uid) {
    const tok = extractToken(req);
    if (tok) {
      try {
        const payload = await verifyToken(tok);
        uid = String(payload?.id || "");
      } catch {
        uid = "";
      }
    }
  }
  if (!uid) return null;
  const obj = await dbojs.queryOne({ id: uid });
  if (!obj) return null;
  const name = String(obj.data?.name || obj.id);
  // deno-lint-ignore no-explicit-any
  const cpr: any = obj.data?.cpr || null;
  const avatar = String(
    obj.data?.avatar || obj.data?.image || "",
  );
  return {
    id: obj.id,
    name,
    initials: name.slice(0, 2).toUpperCase() || "ER",
    avatar,
    isStaff: isStaffObj(obj),
    approved: isApprovedCpr(obj),
    hasSheet: Boolean(cpr && (cpr.role || cpr.method || cpr.stats)),
    hasDeck: hasDeckInCpr(cpr),
    raw: obj,
  };
}
