/**
 * Edgerunners roll extensions: erm-style /roll & +roll shorthand,
 * luck spend, NdX+mod, and +damage / /damage.
 */
import { addCmd, dbojs, registerCmdMiddleware } from "@ursamu/mush";
import type { IUrsamuSDK } from "@ursamu/mush";

type StatKey =
  | "int"
  | "ref"
  | "dex"
  | "tech"
  | "cool"
  | "will"
  | "luck"
  | "move"
  | "body"
  | "emp";

const STAT_MAP: Record<string, StatKey> = {
  int: "int",
  intelligence: "int",
  ref: "ref",
  reflexes: "ref",
  dex: "dex",
  dexterity: "dex",
  tech: "tech",
  technique: "tech",
  cool: "cool",
  will: "will",
  willpower: "will",
  luck: "luck",
  move: "move",
  body: "body",
  emp: "emp",
  empathy: "emp",
};

const SKILL_STATS: Record<string, { label: string; stat: StatKey }> = {
  concentration: { label: "Concentration", stat: "will" },
  conceal_reveal_object: { label: "Conceal/Reveal Object", stat: "int" },
  lip_reading: { label: "Lip Reading", stat: "int" },
  perception: { label: "Perception", stat: "int" },
  tracking: { label: "Tracking", stat: "int" },
  athletics: { label: "Athletics", stat: "dex" },
  contortionist: { label: "Contortionist", stat: "dex" },
  dance: { label: "Dance", stat: "dex" },
  endurance: { label: "Endurance", stat: "will" },
  resist_torture_drugs: { label: "Resist Torture/Drugs", stat: "will" },
  stealth: { label: "Stealth", stat: "dex" },
  drive_land_vehicle: { label: "Drive Land Vehicle", stat: "ref" },
  pilot_air_vehicle: { label: "Pilot Air Vehicle", stat: "ref" },
  pilot_sea_vehicle: { label: "Pilot Sea Vehicle", stat: "ref" },
  riding: { label: "Riding", stat: "ref" },
  accounting: { label: "Accounting", stat: "int" },
  animal_handling: { label: "Animal Handling", stat: "int" },
  bureaucracy: { label: "Bureaucracy", stat: "int" },
  business: { label: "Business", stat: "int" },
  composition: { label: "Composition", stat: "int" },
  criminology: { label: "Criminology", stat: "int" },
  cryptography: { label: "Cryptography", stat: "int" },
  deduction: { label: "Deduction", stat: "int" },
  education: { label: "Education", stat: "int" },
  gamble: { label: "Gamble", stat: "int" },
  library_search: { label: "Library Search", stat: "int" },
  local_expert: { label: "Local Expert", stat: "int" },
  science: { label: "Science", stat: "int" },
  tactics: { label: "Tactics", stat: "int" },
  wilderness_survival: { label: "Wilderness Survival", stat: "int" },
  brawling: { label: "Brawling", stat: "dex" },
  evasion: { label: "Evasion", stat: "dex" },
  martial_arts: { label: "Martial Arts", stat: "dex" },
  melee_weapon: { label: "Melee Weapon", stat: "dex" },
  acting: { label: "Acting", stat: "cool" },
  play_instrument: { label: "Play Instrument", stat: "tech" },
  wardrobe_style: { label: "Wardrobe & Style", stat: "cool" },
  archery: { label: "Archery", stat: "ref" },
  autofire: { label: "Autofire", stat: "ref" },
  handgun: { label: "Handgun", stat: "ref" },
  heavy_weapons: { label: "Heavy Weapons", stat: "ref" },
  shoulder_arms: { label: "Shoulder Arms", stat: "ref" },
  bribery: { label: "Bribery", stat: "cool" },
  conversation: { label: "Conversation", stat: "emp" },
  human_perception: { label: "Human Perception", stat: "emp" },
  interrogation: { label: "Interrogation", stat: "cool" },
  persuasion: { label: "Persuasion", stat: "cool" },
  personal_grooming: { label: "Personal Grooming", stat: "cool" },
  streetwise: { label: "Streetwise", stat: "cool" },
  trading: { label: "Trading", stat: "cool" },
  language_streetslang: { label: "Language (Streetslang)", stat: "int" },
  language_spanish: { label: "Language (Spanish)", stat: "int" },
  language_chinese: { label: "Language (Chinese)", stat: "int" },
  language_japanese: { label: "Language (Japanese)", stat: "int" },
  language_german: { label: "Language (German)", stat: "int" },
  language_french: { label: "Language (French)", stat: "int" },
  air_vehicle_tech: { label: "Air Vehicle Tech", stat: "tech" },
  basic_tech: { label: "Basic Tech", stat: "tech" },
  cybertech: { label: "Cybertech", stat: "tech" },
  demolitions: { label: "Demolitions", stat: "tech" },
  electronics_security_tech: {
    label: "Electronics/Security Tech",
    stat: "tech",
  },
  first_aid: { label: "First Aid", stat: "tech" },
  forgery: { label: "Forgery", stat: "tech" },
  land_vehicle_tech: { label: "Land Vehicle Tech", stat: "tech" },
  paramedic: { label: "Paramedic", stat: "tech" },
  paint_draw_sculpt: { label: "Paint/Draw/Sculpt", stat: "tech" },
  photography_film: { label: "Photography/Film", stat: "tech" },
  pick_lock: { label: "Pick Lock", stat: "tech" },
  pick_pocket: { label: "Pick Pocket", stat: "tech" },
  sea_vehicle_tech: { label: "Sea Vehicle Tech", stat: "tech" },
  weaponstech: { label: "Weaponstech", stat: "tech" },
  surgery: { label: "Surgery", stat: "tech" },
  pharmaceuticals: { label: "Pharmaceuticals", stat: "tech" },
  cryosystem_operation: { label: "Cryosystem Operation", stat: "tech" },
  interface: { label: "Interface", stat: "int" },
};

const VEHICLE_SKILLS = new Set([
  "drive_land_vehicle",
  "pilot_air_vehicle",
  "pilot_sea_vehicle",
]);

const SOCIAL_SKILLS = new Set([
  "bribery",
  "conversation",
  "human_perception",
  "interrogation",
  "persuasion",
  "personal_grooming",
  "streetwise",
  "trading",
]);

const SLASH_TO_PLUS_RE =
  /^\/(roll|damage|init|attack|brawl|facedown|deathsave|luck|stabilize|firstaid)(?=$|\s|\/)/i;

const d10 = () => Math.floor(Math.random() * 10) + 1;
const d6 = () => Math.floor(Math.random() * 6) + 1;

function rollD10Explode(): { base: number; extra: number; total: number } {
  const base = d10();
  if (base === 10) {
    const extra = d10();
    return { base, extra, total: base + extra };
  }
  if (base === 1) {
    const extra = d10();
    return { base, extra: -extra, total: base - extra };
  }
  return { base, extra: 0, total: base };
}

function resolveSkillKey(raw: string): string | undefined {
  const norm = raw.trim().toLowerCase().replace(/[\s/&_-]+/g, "_");
  if (!norm) return undefined;
  if (SKILL_STATS[norm]) return norm;
  const keys = Object.keys(SKILL_STATS);
  const exactLabel = keys.find(
    (k) => SKILL_STATS[k].label.toLowerCase().replace(/[\s/&_-]+/g, "_") ===
      norm,
  );
  if (exactLabel) return exactLabel;
  return keys.find((k) => k.startsWith(norm));
}

function woundPenalty(woundState: unknown): number {
  if (woundState === "seriously") return -2;
  if (woundState === "mortally") return -4;
  return 0;
}

// deno-lint-ignore no-explicit-any
function getCyberBonus(cpr: any, skillKey: string): number {
  if (!Array.isArray(cpr?.cyberware)) return 0;
  let bonus = 0;
  for (const cw of cpr.cyberware) {
    const map = cw?.skillBonuses;
    if (map && typeof map[skillKey] === "number") {
      bonus += map[skillKey];
    }
  }
  return bonus;
}

function parseDamageDiceFromDetail(detail: string): number {
  const m = /(\d+)\s*d6/i.exec(detail);
  return m ? Math.max(1, Math.min(12, parseInt(m[1], 10))) : 0;
}

function brawlDiceForBody(body: number): number {
  if (body >= 11) return 4;
  if (body >= 7) return 3;
  if (body >= 5) return 2;
  return 1;
}

export function shouldInterceptRoll(args: string): boolean {
  const trimmed = args.trim();
  if (!trimmed) return true;
  if (/\b(?:with\s+)?luck\s+\d+/i.test(trimmed)) return true;
  if (/\bvs\s+dv\s*\d+$/i.test(trimmed)) return true;
  if (/^\d*d\d+\s*[+-]\s*\d+$/i.test(trimmed)) return true;
  if (/^\d*d\d+$/i.test(trimmed)) return false;
  const stripped = trimmed.replace(/\s+vs\s+(?:dv\s*)?\d+$/i, "").trim();
  return !stripped.includes("+");
}

async function execErmRoll(u: IUrsamuSDK, rawArgs: string): Promise<void> {
  const cleaned = u.util.stripSubs(rawArgs).trim();
  if (!cleaned) {
    u.send(
      "Usage: +roll <skill|stat|stat+skill> [vs <DV>] [luck <N>] " +
        "or +roll <NdX>[+/-mod]",
    );
    return;
  }

  let luckReq = 0;
  const withoutLuck = cleaned.replace(
    /\s+(?:with\s+)?luck\s+(\d+)/i,
    (_, n) => {
      luckReq = Math.max(0, parseInt(n, 10) || 0);
      return "";
    },
  ).trim();

  // Plain dice with optional +/- modifier (e.g. 2d6+3, 1d10-1)
  const diceMod = /^(\d*)d(\d+)\s*([+-]\s*\d+)?$/i.exec(withoutLuck);
  if (diceMod) {
    const count = Math.max(1, parseInt(diceMod[1] || "1", 10));
    const sides = parseInt(diceMod[2], 10);
    const mod = diceMod[3]
      ? parseInt(diceMod[3].replace(/\s+/g, ""), 10)
      : 0;
    if (count > 20 || sides > 100 || sides < 2) {
      u.send("Dice expression out of range (max 20d100).");
      return;
    }
    const name = u.util.displayName(u.me, u.me);
    if (count === 1 && sides === 10 && mod === 0) {
      const { base, extra, total } = rollD10Explode();
      const extraTxt = extra > 0
        ? ` + ${extra} (crit!)`
        : extra < 0
        ? ` - ${Math.abs(extra)} (fumble!)`
        : "";
      const line = `${name} rolls 1d10 -> ${base}${extraTxt} = ${total}`;
      u.send(line);
      u.here.broadcast?.(line, { exclude: [u.me.id] });
      return;
    }
    const rolls = Array.from(
      { length: count },
      () => Math.floor(Math.random() * sides) + 1,
    );
    const sum = rolls.reduce((a, b) => a + b, 0) + mod;
    const modTxt = mod > 0 ? ` + ${mod}` : mod < 0 ? ` - ${-mod}` : "";
    const label = `${count}d${sides}${modTxt.replace(/\s+/g, "")}`;
    const line = `${name} rolls ${label} -> [${rolls.join(", ")}]` +
      `${modTxt} = ${sum}`;
    u.send(line);
    u.here.broadcast?.(line, { exclude: [u.me.id] });
    return;
  }

  const vsMatch = /^(.+?)\s+vs\s+(?:dv\s*)?(\d+)$/i.exec(withoutLuck);
  const dv = vsMatch ? parseInt(vsMatch[2], 10) : undefined;
  const expr = (vsMatch ? vsMatch[1] : withoutLuck).trim();

  // deno-lint-ignore no-explicit-any
  const cpr = u.me.state.cpr as Record<string, any> | undefined;
  const empBase = Number(cpr?.stats?.empBase ?? cpr?.stats?.emp ?? 5);
  const hl = Number(cpr?.humanityLoss ?? 0);
  const liveEmp = Math.max(0, empBase - Math.floor(hl / 10));
  if (cpr && liveEmp <= 0) {
    u.send(
      "Your character has full cyberpsychosis and is under GM control.",
    );
    return;
  }

  let statKey: StatKey | undefined;
  let skillKey: string | undefined;
  let skillLabel = "";
  let flatMod = 0;

  if (expr.includes("+")) {
    const parts = expr.split("+").map((p) => p.trim());
    statKey = STAT_MAP[parts[0].toLowerCase()];
    if (!statKey) {
      u.send(`Unknown stat "${parts[0]}".`);
      return;
    }
    const rawSk = parts[1] || "";
    skillKey = resolveSkillKey(rawSk) ??
      rawSk.toLowerCase().replace(/\s+/g, "_");
    skillLabel = SKILL_STATS[skillKey]?.label ?? rawSk;
    flatMod = parts[2] ? parseInt(parts[2], 10) || 0 : 0;
  } else {
    const statOnly = STAT_MAP[expr.toLowerCase()];
    if (statOnly) {
      statKey = statOnly;
    } else {
      skillKey = resolveSkillKey(expr);
      if (!skillKey) {
        u.send(`No skill or stat called "${expr}".`);
        return;
      }
      statKey = SKILL_STATS[skillKey].stat;
      skillLabel = SKILL_STATS[skillKey].label;
    }
  }

  const statVal = statKey === "emp"
    ? (cpr ? liveEmp : 5)
    : Number(cpr?.stats?.[statKey] ?? 5);
  const skillVal = skillKey ? Number(cpr?.skills?.[skillKey] ?? 0) : 0;
  const wPen = cpr ? woundPenalty(cpr.woundState) : 0;
  const cBonus = cpr && skillKey ? getCyberBonus(cpr, skillKey) : 0;
  const empLost = Math.max(0, empBase - liveEmp);
  const psychoPen = cpr && empLost > 0 && skillKey &&
      SOCIAL_SKILLS.has(skillKey)
    ? -Math.min(2, Math.floor(empLost / 2))
    : 0;
  const motoBonus = cpr?.role === "nomad" && skillKey &&
      VEHICLE_SKILLS.has(skillKey)
    ? Number(cpr.roleRank ?? 0)
    : 0;

  let luckSpent = 0;
  if (luckReq > 0 && cpr?.stats) {
    const avail = Math.max(0, Number(cpr.stats.luck ?? 0));
    luckSpent = Math.min(luckReq, avail);
    if (luckSpent > 0) {
      await u.db.modify(u.me.id, "$set", {
        "state.cpr.stats.luck": avail - luckSpent,
      });
    }
  }

  const { base, extra, total: d10Total } = rollD10Explode();
  const total = statVal + skillVal + flatMod + wPen + cBonus +
    psychoPen + motoBonus + luckSpent + d10Total;

  const name = u.util.displayName(u.me, u.me);
  const statLbl = statKey.toUpperCase();
  let line = `${name} :: ${statLbl}(${statVal})`;
  if (skillLabel) line += ` + ${skillLabel}(${skillVal})`;
  if (flatMod !== 0) line += ` ${flatMod > 0 ? `+${flatMod}` : flatMod}`;
  if (wPen < 0) line += ` ${wPen}(wound)`;
  line += ` + 1d10(${base}${
    extra > 0 ? `+${extra}` : extra < 0 ? `${extra}` : ""
  })`;
  if (cBonus > 0) line += ` + Cyber:${cBonus}`;
  if (psychoPen < 0) line += ` ${psychoPen}(Psycho)`;
  if (luckSpent > 0) line += ` + LUCK:${luckSpent}`;
  if (base === 10) line += "  [CRIT!]";
  if (base === 1) line += "  [FUMBLE!]";
  if (motoBonus > 0) line += ` + Moto:${motoBonus}`;
  line += `  = ${total}`;
  if (dv !== undefined) {
    const ok = total >= dv;
    line += `  vs DV${dv} -> ${ok ? "SUCCESS" : "FAILURE"}`;
  }

  u.send(line);
  u.here.broadcast?.(line, { exclude: [u.me.id] });
}

function execDamage(u: IUrsamuSDK, rawArgs: string): void {
  const arg = u.util.stripSubs(rawArgs).trim().toLowerCase();
  // deno-lint-ignore no-explicit-any
  const cpr = u.me.state.cpr as Record<string, any> | undefined;
  const name = u.util.displayName(u.me, u.me);

  let label = "Brawl";
  let dice = cpr ? brawlDiceForBody(Number(cpr.stats?.body ?? 5)) : 2;

  if (arg !== "brawl" && Array.isArray(cpr?.gear)) {
    // deno-lint-ignore no-explicit-any
    const weapons = cpr.gear.filter((g: any) =>
      String(g?.kind || g?.category || "").toLowerCase() === "weapon"
    );
    // deno-lint-ignore no-explicit-any
    const picked = (arg && weapons.find((w: any) =>
      String(w.name || "").toLowerCase().includes(arg)
    )) ||
      // deno-lint-ignore no-explicit-any
      weapons.find((w: any) => w.equipped) ||
      weapons[0];
    if (picked) {
      const parsed = parseDamageDiceFromDetail(
        String(picked.damage || picked.detail || ""),
      );
      if (parsed > 0) {
        dice = parsed;
        label = String(picked.name || "Weapon");
      }
    }
  }

  const rolls = Array.from({ length: dice }, () => d6());
  const total = rolls.reduce((a, b) => a + b, 0);
  const crit = rolls.filter((r) => r === 6).length > 1;
  const line = `${name} :: ${label} damage ${dice}d6 (${rolls.join(", ")})` +
    ` = ${total}${crit ? "  [CRITICAL INJURY! +5 HP]" : ""}`;
  u.send(line);
  u.here.broadcast?.(line, { exclude: [u.me.id] });
}

let registered = false;

export function registerRollCommands(): void {
  if (registered) return;
  registered = true;

  registerCmdMiddleware(async (ctx, next) => {
    const raw = String(ctx.msg || "").trim();
    if (SLASH_TO_PLUS_RE.test(raw)) {
      ctx.msg = "+" + raw.slice(1);
    }
    const m = /^\+roll(?:\s+([\s\S]*))?$/i.exec(ctx.msg.trim());
    if (m && shouldInterceptRoll(m[1] || "")) {
      ctx.msg = `+ermroll ${m[1] || ""}`.trim();
    }
    await next();
  });

  addCmd({
    name: "+ermroll",
    pattern: /^\+ermroll(?:\s+(.*))?$/i,
    lock: "connected",
    category: "Cyberpunk RED",
    help: "Roll a skill, stat, or dice expression (erm/CPR shorthand).",
    exec: async (u: IUrsamuSDK) => {
      await execErmRoll(u, u.cmd.args[0] ?? "");
    },
  });

  addCmd({
    name: "+damage",
    pattern: /^\+damage(?:\s+(.*))?$/i,
    lock: "connected",
    category: "Cyberpunk RED",
    help: "+damage [<weapon|brawl>] -- Roll weapon or brawl damage (Nd6).",
    exec: (u: IUrsamuSDK) => {
      execDamage(u, u.cmd.args[0] ?? "");
    },
  });

  addCmd({
    name: "+shortdesc",
    pattern: /^\+shortdesc(?:\s+(.*))?$/i,
    lock: "connected",
    category: "Character",
    help: "+shortdesc [<text>|clear] -- Set or clear your short room description.",
    exec: async (u: IUrsamuSDK) => {
      const raw = (u.cmd.args[0] ?? "").trim();
      const next = !raw || raw.toLowerCase() === "clear" ? "" : raw.slice(0, 160);
      await dbojs.modify({ id: u.me.id }, "$set", { "data.shortdesc": next });
      u.send(next ? `Shortdesc set: ${next}` : "Shortdesc cleared.");
    },
  });
}
