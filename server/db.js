import fs from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import pg from "pg";
import { getAllRegions, getAllDistricts, getAllCities } from "uzbgeo";
export const live = Boolean(process.env.DATABASE_URL);
export const dataDir = process.env.DATA_DIR || ".data";
export const demoId = "00000000-0000-4000-8000-000000000001";
export async function connect() {
  if (process.env.NODE_ENV === "production" && !live)
    throw Error("DATABASE_URL required for production");
  if (
    live &&
    (!process.env.SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY ||
      !process.env.SUPABASE_ANON_KEY)
  )
    throw Error("Supabase configuration required");
  await fs.mkdir(dataDir, { recursive: true });
  if (!live) return new PGlite(dataDir + "/pg", { extensions: { postgis } });
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    options: "-c search_path=registry,public,extensions",
  });
  return {
    close: () => pool.end(),
    query: (s, p) => pool.query(s, p),
    transaction: async (fn) => {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const v = await fn({
          query: (s, p) => c.query(s, p),
          exec: (s) => c.query(s),
        });
        await c.query("commit");
        return v;
      } catch (e) {
        await c.query("rollback");
        throw e;
      } finally {
        c.release();
      }
    },
  };
}
export async function migrate(db) {
  await db.query("set search_path=registry,public,extensions");
  await db.transaction(async (tx) => {
    await tx.query("select pg_advisory_xact_lock(470051)");
    if (
      (await tx.query("select to_regclass('registry.analogs') as existing"))
        .rows[0].existing
    )
      return;
    await tx.exec(
      await fs.readFile(
        new URL("../db/001_registry.sql", import.meta.url),
        "utf8",
      ),
    );
    for (const r of getAllRegions()) {
      const { id } = (
        await tx.query(
          "insert into regions(code,name) values($1,$2) returning id",
          [r.slug, r.titles.uz],
        )
      ).rows[0];
      const districts = new Map();
      for (const d of getAllDistricts().filter(
        (x) => x.regionSlug === r.slug,
      )) {
        districts.set(
          d.slug,
          (
            await tx.query(
              "insert into districts(region_id,code,name) values($1,$2,$3) returning id",
              [id, d.slug, d.names.uz === "Sirg'ali" ? "Sergeli" : d.names.uz],
            )
          ).rows[0].id,
        );
      }
      const cities = getAllCities().filter((x) => x.regionSlug === r.slug);
      if (r.slug === "tashkent_city")
        cities.push({ slug: "tashkent", names: { uz: "Toshkent" } });
      for (const c of cities)
        await tx.query(
          "insert into cities(region_id,code,name,district_id) values($1,$2,$3,$4)",
          [id, c.slug, c.names.uz, districts.get(c.districtSlug) || null],
        );
    }
  });
  await db.transaction(async (tx) => {
    await tx.query("select pg_advisory_xact_lock(470051)");
    await tx.query(
      "create table if not exists registry.schema_versions(version int primary key)",
    );
    await tx.query(
      "alter table registry.schema_versions enable row level security",
    );
    if (
      !(
        await tx.query(
          "select version from registry.schema_versions where version=2",
        )
      ).rows.length
    ) {
      await tx.exec(
        await fs.readFile(
          new URL("../db/002_retention.sql", import.meta.url),
          "utf8",
        ),
      );
      await tx.query("insert into registry.schema_versions values(2)");
    }
  });
}
