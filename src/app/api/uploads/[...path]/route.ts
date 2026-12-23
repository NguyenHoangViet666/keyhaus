import { readUpload } from "@/lib/uploads/images";

/**
 * Uploaded images (PLAN 13). `next start` only serves what was in `public/`
 * at build time, so files added later go through here. Names never change
 * their content, hence the endless cache. Public: these are shop pictures.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/uploads/[...path]">,
): Promise<Response> {
  const { path } = await params;
  const [name = ""] = path;
  const bytes = path.length === 1 ? await readUpload(name) : null;
  if (!bytes) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
