import { assertEquals } from "@std/assert";
import {
  cyberDivider,
  cyberFooter,
  cyberHeader,
  formatRoomLine,
  visualLen,
} from "../src/fe/look.ts";

Deno.test("LOOK-1: formatRoomLine uses 25-char name, 5-char idle, and clips shortdesc with ...", () => {
  const line = formatRoomLine("Kumakun", "0s", "A cybered-up netrunner leaning against the neon bar.", 78);
  assertEquals(visualLen(line) <= 78, true);
  assertEquals(line.endsWith("..."), true);
  // 1 leading space + 25 name + 1 space + 5 idle + 1 space = 33 prefix chars
  assertEquals(line.slice(0, 33), " Kumakun                   0s    ");
});

Deno.test("LOOK-2: formatRoomLine adapts to wider screen widths without truncating", () => {
  const short = "Leaning against the neon bar watching the rain.";
  const line = formatRoomLine("%ch%cyKumakun%cn", "%ch%cg12m%cn", short, 100);
  assertEquals(visualLen(line) <= 100, true);
  assertEquals(line.includes("..."), false);
  assertEquals(line.endsWith(short), true);
});

Deno.test("LOOK-3: cyberpunk header, divider, and footer match target visual width", () => {
  assertEquals(visualLen(cyberHeader("Night City", "=", 78)), 78);
  assertEquals(visualLen(cyberDivider("Players", "-", 78)), 78);
  assertEquals(visualLen(cyberFooter("", "=", 78)), 78);
  assertEquals(visualLen(cyberHeader("Night City", "=", 100)), 100);
  assertEquals(visualLen(cyberDivider("Exits", "-", 100)), 100);
  assertEquals(visualLen(cyberFooter("", "=", 100)), 100);
});
