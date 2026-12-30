/**
 * Edgerunners telnet room look layout & +shortdesc command.
 *
 * Overrides CONFORMAT to lay out Players / Contents rows using the looker's
 * screen width:
 *   <charname/moniker (25)> <idle (5)> <shortdesc or +shortdesc to set. (rest, "..." if too long)>
 */
import {
  _clearFormatHandlers,
  addCmd,
  applyLayoutFromConfig,
  cmds,
  dbojs,
  divider,
  execLook,
  footer,
  gameHooks,
  header,
  registerDivider,
  registerFooter,
  registerFormatHandler,
  registerHeader,
} from "@ursamu/mush";
import type { IDBObj, IUrsamuSDK } from "@ursamu/mush";

const DEFAULT_WIDTH = 78;
const NAME_W = 25;
const IDLE_W = 5;
const SHORTDESC_PROMPT = "%cc+shortdesc <text> to set.%cn";

export function cyberHeader(title = "", _filler = "=", width = DEFAULT_WIDTH): string {
  const w = Math.max(20, width);
  const clean = oneLineDesc(title);
  if (!clean) {
    return `%ch%cc//%cn%ch%cm${"=".repeat(Math.max(2, w - 4))}%cn%ch%cc//%cn`;
  }
  const tag = `%ch%cc//%cn%ch%cm[%cn %ch%cy${clean}%cn %ch%cm]%cn`;
  const rem = Math.max(2, w - visualLen(tag) - 2);
  return `${tag}%ch%cc${"=".repeat(rem)}//%cn`;
}

export function cyberDivider(label = "", _filler = "-", width = DEFAULT_WIDTH): string {
  const w = Math.max(20, width);
  const clean = oneLineDesc(label).toUpperCase();
  if (!clean) {
    return `%ch%cc--%cn%ch%cm${"-".repeat(Math.max(2, w - 4))}%cn%ch%cc--%cn`;
  }
  const tag = `%ch%cc--%cn%ch%cm[%cn %ch%cc${clean}%cn %ch%cm]%cn`;
  const rem = Math.max(2, w - visualLen(tag) - 2);
  return `${tag}%ch%cc${"-".repeat(rem)}--%cn`;
}

export function cyberFooter(_str = "", _filler = "=", width = DEFAULT_WIDTH): string {
  const w = Math.max(20, width);
  return `%ch%cc//%cn%ch%cm==%cn%ch%cc${"=".repeat(Math.max(2, w - 8))}%cn%ch%cm==%cn%ch%cc//%cn`;
}

const TOKEN_RE = /^(?:<#[0-9a-fA-F]{6}>|%c[a-zA-Z]|%[nrtbR]|\x1b\[[0-9;]*m)/;

export function visualLen(s: string): number {
  return String(s ?? "")
    .replace(/<#[0-9a-fA-F]{6}>/g, "")
    .replace(/%c[a-zA-Z]/g, "")
    .replace(/%[nrtbR]/g, "")
    .replace(/\x1b\[[0-9;]*m/g, "")
    .length;
}

export function truncateVisual(s: string, maxCols: number): string {
  if (maxCols <= 0) return "";
  const str = String(s ?? "");
  let out = "";
  let vis = 0;
  let i = 0;
  while (i < str.length && vis < maxCols) {
    const m = TOKEN_RE.exec(str.slice(i));
    if (m) {
      out += m[0];
      i += m[0].length;
      continue;
    }
    out += str[i];
    vis++;
    i++;
  }
  return out;
}

export function padVisual(s: string, width: number, ellipsis = "..."): string {
  const raw = String(s ?? "");
  const len = visualLen(raw);
  if (len === width) return raw;
  if (len > width) {
    if (width <= ellipsis.length) return truncateVisual(raw, width);
    return truncateVisual(raw, width - ellipsis.length) + ellipsis;
  }
  return raw + " ".repeat(width - len);
}

export function oneLineDesc(desc: string): string {
  return String(desc ?? "")
    .replace(/%r/gi, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ +/g, " ")
    .trim();
}

export function formatRoomLine(
  name: string,
  idle: string,
  shortDesc: string,
  width: number = DEFAULT_WIDTH,
): string {
  const prefix =
    " " +
    padVisual(name, NAME_W) +
    " " +
    padVisual(idle || "", IDLE_W) +
    " ";
  const maxShort = Math.max(0, width - visualLen(prefix));
  let body = oneLineDesc(shortDesc);
  if (maxShort <= 0) {
    return truncateVisual(prefix.replace(/\s+$/, ""), width);
  }
  if (visualLen(body) > maxShort) {
    if (maxShort <= 3) {
      body = truncateVisual(body, maxShort);
    } else {
      body = truncateVisual(body, maxShort - 3) + "...";
    }
  }
  const row = (prefix + body).replace(/\s+$/, "");
  if (visualLen(row) <= width) return row;
  return width <= 3
    ? truncateVisual(row, width)
    : truncateVisual(row, width - 3) + "...";
}

export function resolveScreenWidth(actor: IDBObj): number {
  const bag = {
    ...((actor as { data?: Record<string, unknown> }).data ?? {}),
    ...(actor.state ?? {}),
  } as Record<string, unknown>;
  const raw = bag.termWidth ?? bag.screenwidth ?? bag.width;
  let n = DEFAULT_WIDTH;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    n = Math.trunc(raw);
  } else if (typeof raw === "string" && /^\d+$/.test(raw.trim())) {
    n = parseInt(raw.trim(), 10);
  }
  return Math.max(40, Math.min(160, n));
}

function isExitObj(o: IDBObj): boolean {
  return o.flags.has("exit") || String(o.state?.type || "") === "exit";
}

function canSeeDark(actor: IDBObj): boolean {
  return actor.flags.has("wizard") ||
    actor.flags.has("superuser") ||
    actor.flags.has("admin") ||
    actor.flags.has("staff") ||
    actor.flags.has("see_all");
}

function coloredName(obj: IDBObj, u: IUrsamuSDK, actor: IDBObj): string {
  const moniker = (obj.state?.moniker as string) || "";
  if (moniker) return moniker;
  const disp = u.util.displayName ? String(u.util.displayName(obj, actor) || "").trim() : "";
  if (disp) return disp;
  const rawName = (obj.state?.name as string) || obj.name || "Unknown";
  const nameColor = (obj.state?.name_color as string) || "";
  if (nameColor && rawName.length > 0) {
    return `${nameColor}${rawName[0]}%cn%ch%cw${rawName.slice(1)}%cn`;
  }
  return rawName;
}

function formatIdle(lastCommand: number | undefined): string {
  if (lastCommand === undefined || isNaN(lastCommand)) return "%ch%cc0s%cn";
  const diff = Math.floor((Date.now() - lastCommand) / 1000);
  if (diff <= 0) return "%ch%cc0s%cn";
  if (diff < 60) return `%ch%cg${diff}s%cn`;
  if (diff < 600) return `%ch%cg${Math.floor(diff / 60)}m%cn`;
  if (diff < 3600) return `%ch%cy${Math.floor(diff / 60)}m%cn`;
  if (diff < 86400) return `%ch%cy${Math.floor(diff / 3600)}h%cn`;
  return `%ch%cm${Math.floor(diff / 86400)}d%cn`;
}

function getShortDesc(obj: IDBObj): string {
  const flat =
    (obj.state?.shortdesc as string | undefined) ||
    (obj.state?.["short-desc"] as string | undefined);
  if (flat) return flat;
  const attrs =
    (obj.state?.attributes as { name?: string; value?: string }[]) || [];
  const sd = attrs.find((a) =>
    a.name?.toLowerCase() === "short-desc" ||
    a.name?.toLowerCase() === "shortdesc"
  );
  return sd?.value || "";
}

function stackThingsByName(
  u: IUrsamuSDK,
  actor: IDBObj,
  things: IDBObj[],
): Array<{ rep: IDBObj; count: number; label: string }> {
  const map = new Map<string, { rep: IDBObj; count: number; label: string }>();
  for (const o of things) {
    const label = u.util.displayName(o, actor) || o.name || "?";
    const key = label.toLowerCase().replace(/%c[a-z]/gi, "").trim();
    const hit = map.get(key);
    if (hit) hit.count++;
    else map.set(key, { rep: o, count: 1, label });
  }
  return [...map.values()];
}

const edgerunnersConformatHandler = async (
  u: IUrsamuSDK,
  target: IDBObj,
  idList: string,
): Promise<string | null> => {
  const ids = idList.split(" ").map((id) => id.replace("#", "").trim()).filter(Boolean);
  const contents = target.contents || [];
  const visibleObjs = ids
    .map((id) => contents.find((c) => c.id === id))
    .filter((o): o is IDBObj => o != null);

  const actor = u.me;
  const width = resolveScreenWidth(actor);
  const characters = visibleObjs.filter((o) => o.flags.has("player") && o.flags.has("connected"));
  const objects = visibleObjs.filter((o) =>
    !o.flags.has("player") && !isExitObj(o) && !o.flags.has("room")
  );

  const lines: string[] = [];

  if (characters.length > 0) {
    lines.push(divider("Players", "-", width));
    for (const c of characters) {
      const cName = coloredName(c, u, actor);
      const idle = formatIdle(c.state?.lastCommand as number);
      const desc = getShortDesc(c) || SHORTDESC_PROMPT;
      const canEditChar = await u.canEdit(actor, c);
      const styledName = /%c[a-zA-Z]|<#[0-9a-fA-F]{6}>/.test(cName)
        ? cName
        : `%ch%cw${cName}%cn`;
      const nameOut = (canEditChar || canSeeDark(actor))
        ? `${styledName}%cc(#${c.id})%cn`
        : styledName;
      lines.push(formatRoomLine(nameOut, idle, desc, width));
    }
  }

  if (objects.length > 0) {
    if (target.flags.has("room")) {
      lines.push(divider("Contents", "-", width));
      for (const s of stackThingsByName(u, actor, objects)) {
        const disp = s.count > 1 ? `${s.label} ×${s.count}` : s.label;
        const canEditObj = await u.canEdit(actor, s.rep);
        const styledDisp = /%c[a-zA-Z]|<#[0-9a-fA-F]{6}>/.test(disp)
          ? disp
          : `%ch%cw${disp}%cn`;
        const nameOut = (canEditObj || canSeeDark(actor))
          ? `${styledDisp}%cc(#${s.rep.id})%cn`
          : styledDisp;
        const sd = getShortDesc(s.rep);
        lines.push(formatRoomLine(nameOut, "", sd, width));
      }
    } else {
      const eqWorn: Array<{ name: string; tag: string; sd: string }> = [];
      const other: IDBObj[] = [];
      const seen = new Set<string>();

      for (const o of objects) {
        const disp = u.util.displayName(o, actor) || o.name || "?";
        const plain = disp.replace(/%c[a-zA-Z]/g, "").trim().toLowerCase();
        if (plain) seen.add(plain);
        const kind = String(o.state?.kind || o.state?.type || "").toLowerCase();
        const isWorn = Boolean(o.state?.worn) || o.flags.has("worn") ||
          (Boolean(o.state?.equipped) && kind === "armor");
        const isEquipped = !isWorn &&
          (Boolean(o.state?.equipped) || o.flags.has("equipped") || o.flags.has("wielded"));
        if (isWorn || isEquipped) {
          const canEditObj = await u.canEdit(actor, o);
          const styled = /%c[a-zA-Z]|<#[0-9a-fA-F]{6}>/.test(disp)
            ? disp
            : `%ch%cw${disp}%cn`;
          const nameOut = (canEditObj || canSeeDark(actor))
            ? `${styled}%cc(#${o.id})%cn`
            : styled;
          eqWorn.push({
            name: nameOut,
            tag: isWorn ? "%ch%cyWORN%cn" : "%ch%ccEQUIP%cn",
            sd: getShortDesc(o),
          });
        } else {
          other.push(o);
        }
      }

      const cpr = target.state?.cpr as { gear?: Array<{ name?: string; kind?: string; detail?: string; equipped?: boolean }> } | undefined;
      const cprGear = Array.isArray(cpr?.gear) ? cpr.gear : [];
      const extraOther: Array<{ name: string; sd: string }> = [];
      for (const g of cprGear) {
        const nm = String(g?.name || "").trim();
        if (!nm || seen.has(nm.toLowerCase())) continue;
        seen.add(nm.toLowerCase());
        const kind = String(g?.kind || "").toLowerCase();
        if (g?.equipped) {
          eqWorn.push({
            name: `%ch%cw${nm}%cn`,
            tag: kind === "armor" ? "%ch%cyWORN%cn" : "%ch%ccEQUIP%cn",
            sd: String(g?.detail || ""),
          });
        } else {
          extraOther.push({
            name: `%ch%cw${nm}%cn`,
            sd: String(g?.detail || ""),
          });
        }
      }

      if (eqWorn.length > 0) {
        lines.push(divider("Equipped & Worn", "-", width));
        for (const item of eqWorn) {
          lines.push(formatRoomLine(item.name, item.tag, item.sd, width));
        }
      }
      if (other.length > 0 || extraOther.length > 0) {
        lines.push(divider("Other Items", "-", width));
        for (const s of stackThingsByName(u, actor, other)) {
          const disp = s.count > 1 ? `${s.label} ×${s.count}` : s.label;
          const canEditObj = await u.canEdit(actor, s.rep);
          const styledDisp = /%c[a-zA-Z]|<#[0-9a-fA-F]{6}>/.test(disp)
            ? disp
            : `%ch%cw${disp}%cn`;
          const nameOut = (canEditObj || canSeeDark(actor))
            ? `${styledDisp}%cc(#${s.rep.id})%cn`
            : styledDisp;
          lines.push(formatRoomLine(nameOut, "", getShortDesc(s.rep), width));
        }
        for (const item of extraOther) {
          lines.push(formatRoomLine(item.name, "", item.sd, width));
        }
      }
    }
  }

  if (lines.length === 0) return null;
  lines.unshift("");
  return lines.join("\n");
};

let registered = false;

export function registerLookExtensions(): void {
  if (registered) return;
  registered = true;

  _clearFormatHandlers();
  applyLayoutFromConfig({});
  registerHeader(cyberHeader);
  registerDivider(cyberDivider);
  registerFooter(cyberFooter);
  registerFormatHandler("CONFORMAT", edgerunnersConformatHandler);

  // Keep header, dividers, and footer aligned to looker's screen width when != 78,
  // and ensure a blank line separates the description from the first section divider.
  gameHooks.on("look:text", (bag: { actor?: IDBObj; target?: IDBObj; text?: string }) => {
    if (!bag?.target || !bag.actor || typeof bag.text !== "string") {
      return;
    }
    const width = resolveScreenWidth(bag.actor);
    let txt = bag.text;
    const isRoom = bag.target.flags?.has("room");

    if (!isRoom && !txt.includes(cyberDivider("Equipped & Worn", "-", width)) && !txt.includes(cyberDivider("Other Items", "-", width))) {
      const cpr = bag.target.state?.cpr as { gear?: Array<{ name?: string; kind?: string; detail?: string; equipped?: boolean }> } | undefined;
      const cprGear = Array.isArray(cpr?.gear) ? cpr.gear : [];
      if (cprGear.length > 0) {
        const eqLines: string[] = [];
        const otherLines: string[] = [];
        for (const g of cprGear) {
          const nm = String(g?.name || "").trim();
          if (!nm) continue;
          const kind = String(g?.kind || "").toLowerCase();
          if (g?.equipped) {
            eqLines.push(formatRoomLine(`%ch%cw${nm}%cn`, kind === "armor" ? "%ch%cyWORN%cn" : "%ch%ccEQUIP%cn", String(g?.detail || ""), width));
          } else {
            otherLines.push(formatRoomLine(`%ch%cw${nm}%cn`, "", String(g?.detail || ""), width));
          }
        }
        const extra: string[] = [];
        if (eqLines.length > 0) extra.push(cyberDivider("Equipped & Worn", "-", width), ...eqLines);
        if (otherLines.length > 0) extra.push(cyberDivider("Other Items", "-", width), ...otherLines);
        if (extra.length > 0) {
          const oldFooter = footer("", "=", DEFAULT_WIDTH);
          if (txt.endsWith(oldFooter)) {
            txt = txt.slice(0, -oldFooter.length) + "\n" + extra.join("\n") + "\n" + oldFooter;
          }
        }
      }
    }

    if (width !== DEFAULT_WIDTH) {
      if (isRoom) {
        const oldExits = divider("Exits", "-", DEFAULT_WIDTH);
        if (txt.includes(oldExits)) {
          txt = txt.replace(oldExits, cyberDivider("Exits", "-", width));
        }
      }
      const oldFooter = footer("", "=", DEFAULT_WIDTH);
      if (txt.endsWith(oldFooter)) {
        txt = txt.slice(0, -oldFooter.length) + cyberFooter("", "=", width);
      }
      const nl = txt.indexOf("\n");
      if (nl > 0) {
        const first = txt.slice(0, nl);
        const m = /\[ %ch%cy([\s\S]+?)%cn %ch%cm\]/.exec(first);
        if (m) {
          txt = cyberHeader(m[1], "=", width) + txt.slice(nl);
        }
      }
    }

    if (isRoom) {
      const exitsDiv = cyberDivider("Exits", "-", width);
      const exIdx = txt.indexOf(exitsDiv);
      if (exIdx > 0 && !txt.includes(cyberDivider("Players", "-", width)) && !txt.includes(cyberDivider("Contents", "-", width))) {
        if (txt[exIdx - 1] === "\n" && txt[exIdx - 2] !== "\n") {
          txt = txt.slice(0, exIdx) + "\n" + txt.slice(exIdx);
        }
      }
    }
    bag.text = txt;
  });

  addCmd({
    name: "+shortdesc",
    pattern: /^[+\/]shortdesc(?:\/(\S+))?(?:\s+(.*))?$/i,
    lock: "connected",
    category: "Character",
    help: "+shortdesc <text> | +shortdesc/clear -- Set your short description shown in room looks.",
    exec: async (u: IUrsamuSDK) => {
      const sw = String(u.cmd.args[0] || "").trim().toLowerCase();
      const raw = String(u.cmd.args[1] || "").trim();
      if (sw === "clear" || raw.toLowerCase() === "clear") {
        await dbojs.modify({ id: u.me.id }, "$set", { "data.shortdesc": "" });
        if (u.me.state) u.me.state.shortdesc = "";
        u.send("Short description cleared.");
        return;
      }
      if (!raw) {
        const cur = getShortDesc(u.me);
        u.send(
          cur
            ? `Current shortdesc: ${cur}\nUsage: +shortdesc <text> | +shortdesc/clear`
            : "No short description set. Usage: +shortdesc <text> | +shortdesc/clear",
        );
        return;
      }
      const next = raw.slice(0, 200);
      await dbojs.modify({ id: u.me.id }, "$set", { "data.shortdesc": next });
      if (u.me.state) u.me.state.shortdesc = next;
      u.send(`Short description set to: ${next}`);
    },
  });
}

let lookInstalled = false;

/**
 * Install Edgerunners' `look` command at index 0 of `cmds` (after plugins like
 * `@ursamu/cyberpunk-plugin` load) so telnet room looks use `execLook` with our
 * cyberpunk `CONFORMAT` + `header`/`divider`/`footer`, while player looks in
 * telnet still use the CPR player look.
 */
export function installEdgerunnersLookCommand(): void {
  if (lookInstalled) return;
  lookInstalled = true;

  addCmd({
    name: "look",
    pattern: /^(?:look|l)(?:\s+(.*))?$/i,
    lock: "connected",
    category: "Edgerunners",
    help: "look [<target>] -- Look at the current room, a player, or an object.",
    exec: async (u: IUrsamuSDK) => {
      // Force text look output so both telnet and the /play web client
      // (which parses room headers into .er-room plates) receive text.
      const textSdk = u.clientType === "web"
        ? Object.create(u, { clientType: { value: "telnet" } })
        : u;
      await execLook(textSdk);
    },
  });

  const edIdx = cmds.findIndex((c) =>
    c.name === "look" && c.category === "Edgerunners"
  );
  if (edIdx > 0) {
    cmds.unshift(...cmds.splice(edIdx, 1));
  }
}
