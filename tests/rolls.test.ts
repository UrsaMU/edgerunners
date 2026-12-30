import { assertEquals, assertMatch } from "@std/assert";
import { shouldInterceptRoll } from "../src/fe/rolls.ts";

Deno.test("ROLL-1: shouldInterceptRoll routes erm shorthand and passes CPR", () => {
  // Pass through to @ursamu/cyberpunk
  assertEquals(shouldInterceptRoll("ref+handgun"), false);
  assertEquals(shouldInterceptRoll("cool+persuasion vs 15"), false);
  assertEquals(shouldInterceptRoll("int+library_search+2"), false);
  assertEquals(shouldInterceptRoll("3d6"), false);
  assertEquals(shouldInterceptRoll("1d10"), false);

  // Intercept for erm shorthand, luck spend, or NdX+mod
  assertEquals(shouldInterceptRoll(""), true);
  assertEquals(shouldInterceptRoll("perception vs 13"), true);
  assertEquals(shouldInterceptRoll("ref"), true);
  assertEquals(shouldInterceptRoll("handgun vs 15 luck 2"), true);
  assertEquals(shouldInterceptRoll("ref+handgun with luck 1"), true);
  assertEquals(shouldInterceptRoll("ref + handgun vs dv 15"), true);
  assertEquals(shouldInterceptRoll("2d6+3"), true);
});

Deno.test("ROLL-2: edgerunners-app.js includes er-roll decorator & parser", async () => {
  const js = await Deno.readTextFile("public/js/edgerunners-app.js");
  assertMatch(js, /el\.classList\.contains\('er-roll'\)/);
  assertMatch(js, /parseRollHtml/);
  assertMatch(js, /\(\?:->\|\\u2192\)/);
  assertMatch(js, /\['\/roll '/);
  assertMatch(js, /\['\/damage '/);
});

Deno.test("ROLL-3: shell.ts bumps edgerunners-app.js cache version", async () => {
  const shell = await Deno.readTextFile("src/fe/shell.ts");
  assertMatch(shell, /edgerunners-app\.js\?v=45/);
  assertMatch(shell, /edgerunners-play\.css\?v=17/);
});
