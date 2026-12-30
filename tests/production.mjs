// Exercises the compiled Next.js server in a fresh, disposable local schema.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";

async function availablePort() {
  const tcp = createServer();
  await new Promise((resolve, reject) => tcp.on("error", reject).listen(0, "127.0.0.1", resolve));
  const port = tcp.address().port;
  await new Promise((resolve) => tcp.close(resolve));
  return port;
}

test("Next production server and disposable PostgreSQL schema", { timeout: 60000 }, async (t) => {
  const dbURL = process.env.TEST_DATABASE_URL;
  assert.ok(dbURL, "Provide TEST_DATABASE_URL for a local test database. See README.md.");
  const db = new URL(dbURL);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(db.hostname), "Use only a local test server.");
  const conn = new pg.Client({ connectionString: dbURL });
  await conn.connect();
  const suffix = randomBytes(8).toString("hex"),
    schema = "floorpass_test_" + suffix;
  await conn.query("CREATE SCHEMA " + schema);
  db.searchParams.set("options", "-c search_path=" + schema);
  const username = "organizer";
  const password = randomBytes(32).toString("base64url");
  const port = await availablePort(),
    origin = "http://127.0.0.1:" + port;
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      stdio: ["ignore", "ignore", "inherit"],
      env: {
        ...process.env,
        DATABASE_URL: db.href,
        FLOORPASS_ADMIN_USER: username,
        FLOORPASS_ADMIN_PASSWORD: password,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  t.after(async () => {
    if (server.exitCode === null) {
      server.kill("SIGTERM");
      await Promise.race([new Promise((r) => server.once("exit", r)), sleep(1300)]);
    }
    await conn.query("DROP SCHEMA " + schema + " CASCADE");
    await conn.end();
  });
  async function api(path, expected, { method = "GET", body, cookie, raw } = {}) {
    const res = await fetch(origin + "/api/" + path, {
      method,
      headers: {
        "X-Floor-Pass": "1",
        "Content-Type": raw ? "image/webp" : "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: raw || (body ? JSON.stringify(body) : undefined),
    });
    const data = await res.json().catch(() => null);
    assert.equal(
      res.status,
      expected,
      path + " expected " + expected + " got " + res.status + " " + (data?.error || ""),
    );
    return { data, set: res.headers.get("set-cookie")?.split(";")[0] };
  }
  let html = "";
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(origin);
      html = await r.text();
      if (r.status === 200) break;
    } catch {}
    if (server.exitCode !== null) throw Error("Server stopped");
    await sleep(150);
  }
  assert.ok(html.includes("Nightshift"), "The sample catalog should load");
  assert.ok(!html.includes(password));
  assert.equal((await fetch(origin + "/photos/floor.webp")).status, 200);
  assert.ok((await (await fetch(origin + "/admin")).text()).includes("Organizer login"));
  await api("manage", 403);
  await api("admin", 401, {
    method: "POST",
    body: { username, password: "sample-incorrect" },
  });
  await api("admin", 401, {
    method: "POST",
    body: { username: "wrong-user", password },
  });
  const admin = (await api("admin", 200, { method: "POST", body: { username, password } })).set;
  assert.ok(admin);
  const authHtml = await (await fetch(origin + "/admin", { headers: { cookie: admin } })).text();
  assert.ok(authHtml.includes("Loading Floor Pass CRM"), "The signed-in organizer should see the CRM dashboard");
  assert.ok(!authHtml.includes(password));
  const manager = async () => (await api("manage", 200, { cookie: admin })).data;
  const save = async (event) => api("manage", 200, { method: "POST", cookie: admin, body: { event } });
  const art = readFileSync("public/photos/ira.webp");
  await api("image", 403, { method: "POST", raw: art });
  const photo = (await api("image", 201, { method: "POST", raw: art, cookie: admin })).data.path;
  assert.deepEqual(Buffer.from(await (await fetch(origin + photo)).arrayBuffer()), art);
  await save({
    title: "Integration Night",
    date: "2099-10-10",
    time: "21:00",
    until: "22:30",
    genre: "Techno",
    venue: "Test venue",
    age: 21,
    image: photo,
    lineup: [
      { name: "Opening Act", photo },
      { name: "Local Headliner", photo, headliner: true },
    ],
  });
  const event = (await manager()).events[0];
  assert.equal(event.sample, false);
  assert.ok(event.id);
  assert.equal(event.lineup.find((a) => a.name === "Local Headliner").headliner, true);
  assert.equal(event.lineup.find((a) => a.name === "Opening Act").headliner, false);
  await api("manage", 400, {
    method: "POST",
    cookie: admin,
    body: { event: { ...event, id: "", date: "2027-02-29" } },
  });
  const live = await (await fetch(origin)).text();
  assert.ok(live.includes("Integration Night"), "A saved party should appear on the homepage");
  assert.ok(!live.includes("Nightshift"));
  const booking = (members, phones, extra = {}) => ({
    partyId: event.id,
    mode: members.length === 1 ? "solo" : "group",
    agreed: true,
    promotions: false,
    guests: members.map((gender, i) => ({
      name: "Example Guest",
      phone: "+120255501" + phones[i],
      gender,
      age: "26",
    })),
    ...extra,
  });
  const register = (body, code = 201) => api("passes", code, { method: "POST", body });
  const pair = ["Male", "Female"];
  await register(booking(["Male", "Male"], ["10", "11"]), 400);
  await register(booking(["Female", "Male"], ["10", "11"]), 400);
  await register(booking(["Male", "Male", "Male"], ["10", "11", "12"]), 400);
  const saved = await register(
    booking(["Male", "Male", "Female"], ["10", "11", "12"], { promotions: true }),
  );
  const device = saved.set;
  assert.ok(device);
  const { pass } = saved.data;
  assert.equal(pass.guests.length, 3);
  assert.equal(pass.guests[0].phone, "•••• 0110");
  const my = async () => (await api("passes", 200, { cookie: device })).data.passes;
  assert.equal((await my())[0].promotions, true);
  assert.equal((await api("passes", 200)).data.passes.length, 0);
  await register(booking(pair, ["09", "12"]), 409);
  assert.equal((await manager()).passes.length, 1);
  const patch = (action, cookie, code = 200) =>
    api("passes", code, { method: "PATCH", cookie, body: { id: pass.id, action } });
  await patch("cancel", undefined, 404);
  // Rule 1: end users cannot opt out of promotions from a pass.
  await patch("optout", device, 403);
  assert.equal((await my())[0].promotions, true);
  // Rule 2: end users cannot cancel when allowCancel is disabled in admin.
  assert.equal((await my())[0].canCancel, false);
  await patch("cancel", device, 403);
  // Enable cancellation with a past cutoff -> still blocked (403).
  await save({
    ...event,
    allowCancel: true,
    cancelDate: "2020-01-01",
    cancelTime: "12:00",
  });
  assert.equal((await my())[0].canCancel, false);
  await patch("cancel", device, 403);
  // Reject cancellation cutoff after guest-list cutoff (400).
  await api("manage", 400, {
    method: "POST",
    cookie: admin,
    body: {
      event: { ...event, allowCancel: true, cancelDate: "2099-10-11", cancelTime: "00:00" },
    },
  });
  // Enable cancellation with a future cutoff -> allowed, and promo opt-in stays unchanged (Rule 1).
  await save({
    ...event,
    allowCancel: true,
    cancelDate: "2099-10-10",
    cancelTime: "18:00",
  });
  assert.equal((await my())[0].canCancel, true);
  await patch("cancel", device);
  assert.ok((await my())[0].cancelled);
  await register(booking(pair, ["09", "12"]));
  const solo = await register(booking(["Male"], ["10"]));
  assert.equal(solo.data.pass.promotions, false);
  assert.equal((await manager()).passes.length, 3);
  await api("manage", 200, {
    cookie: admin,
    method: "POST",
    body: { action: "cancel", id: solo.data.pass.id },
  });
  assert.ok((await manager()).passes.find((p) => p.id === solo.data.pass.id).cancelled);
  const simultaneous = await Promise.all(
    [1, 2].map(() =>
      fetch(origin + "/api/passes", {
        method: "POST",
        headers: { "X-Floor-Pass": "1", "Content-Type": "application/json" },
        body: JSON.stringify(booking(pair, ["15", "16"])),
      }),
    ),
  );
  assert.deepEqual(simultaneous.map((r) => r.status).sort(), [201, 409]);
  await save({ ...event, hidden: true });
  await register(booking(["Male"], ["17"]), 409);
  await api("manage", 200, {
    cookie: admin,
    method: "POST",
    body: { action: "visibility", id: event.id, hidden: false },
  });
  assert.equal((await manager()).events[0].hidden, false);
  await api("manage", 200, {
    cookie: admin,
    method: "DELETE",
    body: { id: event.id },
  });
  assert.equal((await manager()).events.length, 0);
  await api("manage", 404, {
    cookie: admin,
    method: "DELETE",
    body: { id: event.id },
  });
  const out = await api("admin", 200, { cookie: admin, method: "DELETE" });
  assert.equal(out.set, "fp_admin=");
  await api("manage", 403, { cookie: out.set });
});
