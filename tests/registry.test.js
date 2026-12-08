import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
const dir = await mkdtemp(path.join(tmpdir(), "fv-test-"));
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
const { migrate, demoId } = await import("../server/db.js");
const { seed } = await import("../server/seed.js");
const { createApp } = await import("../server/app.js");
let db, server, base, first, input;
async function call(route, method = "GET", body, token) {
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(base + route, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}
before(async () => {
  db = new PGlite({ extensions: { postgis } });
  await migrate(db);
  await seed(db);
  await migrate(db);
  await seed(db);
  server = createApp(db).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port + "/api/v1";
  first = (await call("/analogs?limit=1")).data.data[0];
  input = Object.fromEntries(
    [
      "title",
      "region_id",
      "city_id",
      "district_id",
      "neighborhood",
      "street",
      "house",
      "property_type",
      "transaction_type",
      "latitude",
      "longitude",
      "area",
      "rooms",
      "floor",
      "condition",
      "price",
      "currency",
      "listing_date",
    ].map((k) => [k, first[k]]),
  );
  input.listing_date = input.listing_date.slice(0, 10);
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (db) await db.close();
  await rm(dir, { recursive: true, force: true });
});
test("migration and seed are repeatable, filters and original currencies work", async () => {
  const { data } = await call("/dashboard");
  assert.equal(data.total, 36);
  assert.equal(data.active, 34);
  assert.equal(data.prices.length, 2);
  const loc = (await call("/locations")).data;
  assert.equal(loc.regions.length, 14);
  assert(loc.districts.length >= 175);
  const records = (
    await call(
      "/analogs?district_id=" +
        first.district_id +
        "&currency=USD&page=2&limit=1",
    )
  ).data;
  assert.equal(records.data.length, 1);
  assert.equal(records.data[0].currency, "USD");
  assert.notEqual(first.id, records.data[0].id);
});
test("geography expands within district, caps radius and returns reasons", async () => {
  const s = Object.fromEntries(
    [
      "region_id",
      "city_id",
      "district_id",
      "latitude",
      "longitude",
      "property_type",
      "transaction_type",
      "area",
      "rooms",
    ].map((k) => [k, first[k]]),
  );
  const result = await call("/analogs/search", "POST", s);
  assert.equal(result.status, 200);
  assert.equal(result.data.data.length, 3);
  assert(
    result.data.data.every(
      (r) =>
        r.district_id === s.district_id &&
        r.status === "verified" &&
        r.distance_m >= 0 &&
        r.reasons.length &&
        r.similarity <= 100,
    ),
  );
  assert(result.data.data[0].similarity >= result.data.data[1].similarity);
  const far = await call("/analogs/search", "POST", {
    ...s,
    latitude: 42,
    max_radius: 500,
  });
  assert.equal(far.data.data.length, 0);
  assert.equal(far.data.radius, 500);
  const expanded = (
    await call("/analogs/search", "POST", {
      ...s,
      latitude: s.latitude + 0.025,
    })
  ).data;
  assert(expanded.expanded);
  assert.equal(expanded.data.length, 3);
  assert.equal(
    (
      await call("/analogs/search", "POST", {
        ...s,
        transaction_type: "rent",
        max_radius: 500,
      })
    ).data.data.length,
    0,
  );
  assert.equal(
    (await call("/analogs/search", "POST", { ...s, latitude: 91 })).status,
    400,
  );
});
test("upload validates bytes, compresses, stores and versions a complete record", async () => {
  const form = new FormData();
  form.append(
    "file",
    new Blob([await readFile("public/demo/gal-2.jpeg")], {
      type: "image/jpeg",
    }),
    "photo.jpg",
  );
  const res = await fetch(base + "/media", { method: "POST", body: form });
  assert.equal(res.status, 201);
  const photo = await res.json();
  const image = await fetch(new URL(photo.url, base));
  assert.equal(image.status, 200);
  assert.equal(
    (await sharp(Buffer.from(await image.arrayBuffer())).metadata()).format,
    "webp",
  );
  const invalid = new FormData();
  invalid.append("file", new Blob(["not an image"]), "fake.png");
  assert.equal(
    (await fetch(base + "/media", { method: "POST", body: invalid })).status,
    422,
  );
  const v = {
    ...input,
    contact: "Test contact",
    source_url: "https://example.org/test-unique",
    photos: [{ ...photo, description: "Xona" }],
  };
  const created = await call("/analogs", "POST", v);
  assert.equal(created.status, 201);
  const r = created.data;
  assert.equal(r.status, "pending");
  assert.equal(r.photos.length, 1);
  assert.equal(r.demo, true);
  assert.equal((await call("/analogs", "POST", v)).status, 409);
  const upd = await call("/analogs/" + r.id, "PATCH", {
    version: 1,
    price: r.price + 100,
    status: "verified",
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.data.version, 2);
  assert.equal(
    (await call("/analogs/" + r.id, "PATCH", { version: 1, price: 1 })).status,
    409,
  );
  const orig = (await call("/analogs/" + r.id + "?version=1")).data;
  assert.equal(orig.price, r.price);
  assert(!("contact" in orig));
  assert.equal(orig.photos[0].url, photo.url);
  const current = (await call("/analogs/" + r.id)).data;
  assert.equal(current.price_history.length, 2);
  assert.equal(current.contact, "Test contact");
  assert.equal(
    (await call("/analogs/" + r.id, "PATCH", { version: 2, archived: true }))
      .data.archived,
    true,
  );
});
test("export freezes three versions and labels simulation", async () => {
  const items = (await call("/analogs?status=verified&limit=3")).data.data,
    records = items.map(({ id, version }) => ({ id, version }));
  const exp = await call("/analogs/export", "POST", { records, send: true });
  assert.equal(exp.status, 201);
  assert.equal(exp.data.mode, "simulation");
  assert.equal(exp.data.data.records.length, 3);
  assert(!("contact" in exp.data.data.records[0]));
  await call("/analogs/" + items[0].id, "PATCH", {
    version: items[0].version,
    title: "Yangilangan obyekt",
  });
  const saved = (
    await db.query("select data from exports where id=$1", [exp.data.id])
  ).rows[0];
  assert.equal(saved.data.records[0].title, items[0].title);
  assert.equal(
    (
      await call("/analogs/export", "POST", {
        records: [records[0], records[0], records[0]],
      })
    ).status,
    400,
  );
});
test("service clients cannot access demo/private data, write records or manage roles", async () => {
  const key = (await call("/clients", "POST", { name: "Integration test" }))
    .data.token;
  assert.equal((await call("/analogs", "GET", null, key)).data.total, 0);
  assert.equal(
    (await call("/analogs/" + first.id, "GET", null, key)).status,
    404,
  );
  assert.equal((await call("/analogs", "POST", input, key)).status, 403);
  assert.equal((await call("/admin", "GET", null, key)).status, 403);
  assert.equal((await call("/me", "GET", null, "fv_invalid")).status, 401);
  const admin = (await call("/admin")).data;
  assert(!("hash" in admin.clients[0]));
  const reg = (
    await db.query("update users set role='user' where id=$1 returning id", [
      demoId,
    ])
  ).rows[0];
  try {
    assert.equal((await call("/admin")).status, 403);
    assert.equal(
      (
        await call("/analogs/" + first.id, "PATCH", {
          status: "verified",
          version: 2,
        })
      ).status,
      403,
    );
  } finally {
    await db.query("update users set role='admin' where id=$1", [reg.id]);
  }
});
test("adapter sends the documented envelope and checks acknowledgement", async () => {
  const { deliver } = await import("../server/adapter.js");
  const snapshot = { id: "test-id", data: { records: [] } };
  const cfg = {
    FAIR_VALUE_URL: "https://example.org/import",
    FAIR_VALUE_TOKEN: "fixture-token",
  };
  const result = await deliver(snapshot, true, cfg, async (url, request) => {
    assert.equal(request.headers["Idempotency-Key"], snapshot.id);
    assert.deepEqual(JSON.parse(request.body), snapshot);
    return new Response(null, { status: 204 });
  });
  assert.equal(result, "delivered");
  await assert.rejects(
    deliver(
      snapshot,
      true,
      cfg,
      async () => new Response(null, { status: 503 }),
    ),
    (e) => e.status === 502,
  );
});
