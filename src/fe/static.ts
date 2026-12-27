import { extname, join, normalize, SEPARATOR } from "@std/path";

const PUBLIC_ROOT = join(Deno.cwd(), "public");

const MIME: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

export async function servePublicAsset(
  req: Request,
): Promise<Response> {
  const url = new URL(req.url);
  const rel = normalize(decodeURIComponent(url.pathname)).replace(
    /^\/+/,
    "",
  );
  if (rel.includes("..")) {
    return new Response("Forbidden", { status: 403 });
  }
  const filePath = join(PUBLIC_ROOT, rel);
  if (filePath !== PUBLIC_ROOT && !filePath.startsWith(PUBLIC_ROOT + SEPARATOR)) {
    return new Response("Forbidden", { status: 403 });
  }
  try {
    const data = await Deno.readFile(filePath);
    const ct = MIME[extname(filePath).toLowerCase()] ||
      "application/octet-stream";
    return new Response(data, {
      status: 200,
      headers: {
        "Content-Type": ct,
        "Cache-Control": "public, max-age=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not Found", { status: 404 });
  }
}
