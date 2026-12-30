import { adminConfigured, correctCredentials, signIn, signOut } from "@/lib/auth";
import { jsonBody, error, reply, sameSite } from "@/lib/catalog";
import { configured, getDb } from "@/db";

export async function POST(req: Request) {
  const v = await jsonBody(req);
  if (!v) return error("Invalid request.");
  if (!adminConfigured() || !configured())
    return error(
      "Set DATABASE_URL, FLOORPASS_ADMIN_USER and FLOORPASS_ADMIN_PASSWORD before signing in.",
      503,
    );
  if (!correctCredentials(v.username, v.password))
    return error("The username or password is incorrect.", 401);
  try {
    await getDb();
  } catch {
    return error("Check the Postgres connection URL and table permissions.", 503);
  }
  await signIn();
  return reply({ success: true });
}
export async function DELETE(req: Request) {
  if (!sameSite(req)) return error("Invalid request.", 403);
  await signOut();
  return reply({ success: true });
}
