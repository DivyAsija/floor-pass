import { catalog } from "@/lib/catalog";
import { isOwner } from "@/lib/auth";
import { FloorPass } from "./floor-pass";
import { configured } from "@/db";
export const dynamic = "force-dynamic";
export default async function Page() {
  let list;
  try {
    list = await catalog();
  } catch {
    return (
      <main className="wrap empty-stage">
        <img alt="Floor Pass" width="140" src="/brand.svg" />
        <h1 className="long">Back shortly</h1>
        <p>We couldn’t load the party list. Please try again in a moment.</p>
        <a className="textbtn" href="/">
          Refresh
        </a>
      </main>
    );
  }
  return (
    <>
      {!configured() && (
        <div className="preview-banner">
          Read-only preview · Registrations open when the organizer connects a database.
        </div>
      )}
      <FloorPass initial={list} owner={await isOwner()} />
    </>
  );
}
