import { getDb } from "@/db";
import { isOwner } from "@/lib/auth";
import { error, reply, sameSite } from "@/lib/catalog";
import { randomUUID } from "node:crypto";
export async function POST(req: Request) {
  if (!sameSite(req) || !(await isOwner())) return error("Not allowed.", 403);
  if (Number(req.headers.get("content-length")) > 4000000) return error("Try a smaller photo.");
  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length > 4000000) return error("Try a smaller photo.");
  const magic = bytes.subarray(0, 12).toString("hex");
  const mime = magic.startsWith("ffd8ff")
    ? "image/jpeg"
    : magic.startsWith("89504e470d0a1a0a")
      ? "image/png"
      : /^52494646.{8}57454250/.test(magic)
        ? "image/webp"
        : "";
  if (!mime) return error("Use a JPG, PNG or WebP photo.");
  const id = randomUUID();
  await (
    await getDb()
  ).query("INSERT INTO fp_images(id,mime,image) VALUES($1,$2,$3)", [id, mime, bytes]);
  return reply({ path: "/api/image?id=" + id }, 201);
}
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !/^([a-f0-9]{8})-([a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))
    return error("Image not found.", 404);
  const { rows } = await (await getDb()).query("SELECT mime,image FROM fp_images WHERE id=$1", [id]);
  if (!rows.length) return error("Image not found.", 404);
  return new Response(new Uint8Array(rows[0].image), {
    headers: {
      "Content-Type": rows[0].mime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
