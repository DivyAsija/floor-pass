import { adminConfigured, isOwner } from "@/lib/auth";
import { configured } from "@/db";
import { Console } from "./console";
export const dynamic = "force-dynamic";
export const metadata = { title: "Floor Pass — Organizer", robots: { index: false, follow: false } };
export default async function AdminPage() {
  return <Console signedIn={await isOwner()} configured={configured() && adminConfigured()} />;
}
