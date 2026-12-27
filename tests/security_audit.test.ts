import { assertEquals, assertMatch, assertNotMatch } from "@std/assert";
import { join } from "@std/path";
import { isStaffObj } from "../src/fe/auth.ts";
import { renderAuthPage, renderHomePage, renderWikiPage } from "../src/fe/pages.ts";
import { servePublicAsset } from "../src/fe/static.ts";

const TEST_OPTS = { sanitizeResources: false, sanitizeOps: false };

Deno.test("SEC-1: draft/staff-locked wiki files cannot be read via direct slug fallback", TEST_OPTS, async () => {
  const secret = "TOP_SECRET_STAFF_ONLY_TOKEN_98765";
  const slug = "_tdd_audit_secret_test";
  const filePath = join(Deno.cwd(), "wiki", `${slug}.md`);
  await Deno.writeTextFile(
    filePath,
    `---\ntitle: Secret\ndraft: true\nreadLock: staff\n---\n\n${secret}\n`,
  );
  try {
    const res = await renderWikiPage(`/wiki/${slug}`, null, "");
    const html = await res.text();
    assertNotMatch(html, new RegExp(secret));
  } finally {
    await Deno.remove(filePath).catch(() => {});
  }
});

Deno.test("SEC-2: login/register nextUrl rejects external and protocol-relative open redirects", TEST_OPTS, async () => {
  const r1 = renderAuthPage("login", null, "//evil.com/steal");
  const h1 = await r1.text();
  assertNotMatch(h1, /data-next="\/\/evil\.com/);

  const r2 = renderAuthPage("register", null, "https://evil.com/phish");
  const h2 = await r2.text();
  assertNotMatch(h2, /data-next="https:\/\/evil\.com/);
});

Deno.test("SEC-3: wiki markdown links block javascript: and data: URI schemes", TEST_OPTS, async () => {
  const slug = "_tdd_audit_xss_test";
  const filePath = join(Deno.cwd(), "wiki", `${slug}.md`);
  await Deno.writeTextFile(
    filePath,
    `---\ntitle: XSS Test\n---\n\n[click](javascript:alert(1)) and [data](data:text/html,<script>alert(1)</script>)\n`,
  );
  try {
    const res = await renderWikiPage(`/wiki/${slug}`, null, "");
    const html = await res.text();
    assertNotMatch(html, /href="javascript:/i);
    assertNotMatch(html, /href="data:/i);
  } finally {
    await Deno.remove(filePath).catch(() => {});
  }
});

Deno.test("SEC-4: isStaffObj matches exact flag tokens, not substrings", TEST_OPTS, () => {
  assertEquals(isStaffObj({ flags: "player nonadmin" }), false);
  assertEquals(isStaffObj({ flags: "player badwizard" }), false);
  assertEquals(isStaffObj({ flags: "player admin" }), true);
  assertEquals(isStaffObj({ flags: "wizard" }), true);
});

Deno.test("SEC-5: servePublicAsset blocks path traversal outside public/", TEST_OPTS, async () => {
  const res = await servePublicAsset(
    new Request("http://localhost:4203/styles/../../config/config.sample.json"),
  );
  assertEquals(res.status === 403 || res.status === 404, true);
});

Deno.test("SEC-6: HTML responses include defense-in-depth security headers", TEST_OPTS, () => {
  const res = renderHomePage(null);
  assertEquals(res.headers.get("X-Content-Type-Options"), "nosniff");
  assertEquals(res.headers.get("X-Frame-Options"), "DENY");
  assertEquals(
    res.headers.get("Referrer-Policy"),
    "strict-origin-when-cross-origin",
  );
});

Deno.test("SEC-7: client WS feed sanitizes HTML before template.innerHTML", TEST_OPTS, async () => {
  const js = await Deno.readTextFile(
    join(Deno.cwd(), "public", "js", "edgerunners-app.js"),
  );
  assertMatch(js, /function sanitizeWsHtml/);
});
