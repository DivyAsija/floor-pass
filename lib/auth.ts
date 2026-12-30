import { cookies } from "next/headers";
import { randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

const adminCookie = "fp_admin";
const guestCookie = "fp_device";
const lifetime = 60 * 60 * 8;
function adminUser() {
  return process.env.FLOORPASS_ADMIN_USER?.trim() || "";
}
function adminPassword() {
  return process.env.FLOORPASS_ADMIN_PASSWORD || "";
}
function signingKey() {
  const secret = process.env.FLOORPASS_SESSION_SECRET?.trim() || "floor-pass-admin-session-v1";
  return createHmac("sha256", secret).update(adminUser()).update("\0").update(adminPassword()).digest();
}
export function adminConfigured() {
  return adminUser().length > 0 && adminPassword().length >= 8;
}
function hash(input: string) {
  return createHash("sha256").update(input).digest();
}
export function correctCredentials(username: unknown, password: unknown) {
  if (
    !adminConfigured() ||
    typeof username !== "string" ||
    typeof password !== "string" ||
    username.length > 256 ||
    password.length > 2048
  )
    return false;
  const userOk = timingSafeEqual(hash(username.trim()), hash(adminUser()));
  const passOk = timingSafeEqual(hash(password), hash(adminPassword()));
  return userOk && passOk;
}
function options(maxAge: number) {
  return {
    path: "/",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    maxAge,
  };
}
export async function signIn() {
  if (!adminConfigured()) throw new Error("Missing organizer configuration");
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("organizer")
    .setIssuer("floor-pass")
    .setAudience("fp-admin")
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + lifetime)
    .sign(signingKey());
  (await cookies()).set(adminCookie, token, options(lifetime));
}
export async function signOut() {
  (await cookies()).set(adminCookie, "", options(0));
}
export async function isOwner() {
  const token = (await cookies()).get(adminCookie)?.value;
  if (!token || !adminConfigured()) return false;
  try {
    await jwtVerify(token, signingKey(), {
      algorithms: ["HS256"],
      issuer: "floor-pass",
      audience: "fp-admin",
      subject: "organizer",
      maxTokenAge: lifetime,
      requiredClaims: ["iat", "exp"],
    });
    return true;
  } catch {
    return false;
  }
}
export async function visitor(create = false) {
  const jar = await cookies();
  let token = jar.get(guestCookie)?.value || "";
  if (!/^[a-f0-9]{64}$/.test(token)) {
    if (!create) return "";
    token = randomBytes(32).toString("hex");
  }
  if (create) jar.set(guestCookie, token, options(180 * 86400));
  return hash(token).toString("hex");
}
