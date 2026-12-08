import express from "express";
import { deliver } from "./adapter.js";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";
import { z } from "zod";
import { live, dataDir, demoId } from "./db.js";
import { record, search, fail, photoLimit, listQuery } from "./schema.js";
import { one, writeRecord, matchRecords } from "./registry.js";
const bucket = process.env.PHOTO_BUCKET || "analog-photos";
const maxBytes = (Number(process.env.MAX_PHOTO_MB) || 12) * 1024 * 1024;
const hash = (t) => createHash("sha256").update(t).digest("hex");
const admin = (req) => {
  if (req.actor.role !== "admin") fail(403, "Administrator huquqi kerak");
};
const privileged = (u) => ["admin", "moderator"].includes(u.role);
const apiVisible = "not archived and not demo and status='verified'";
const currentUser = (req) => {
  if (req.actor.role === "client") fail(403, "Foydalanuvchi huquqi kerak");
};
export function createApp(db) {
  const app = express(),
    api = express.Router();
  app.disable("x-powered-by");
  const sb = live
    ? createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } },
      )
    : null;
  app.use("/api/v1", api);
  api.use(
    rateLimit({
      windowMs: 60000,
      limit: 600,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: { message: "So‘rovlar chegarasiga yetildi" } },
    }),
    express.json({ limit: "1mb" }),
  );
  api.use((req, res, next) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin &&
      new URL(req.headers.origin).host !== req.headers.host
    )
      return res.status(403).json({ error: { message: "Origin rejected" } });
    res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/health", async (req, res) => {
    await db.query("select 1");
    res.json({ status: "ok" });
  });
  api.get("/config", (req, res) =>
    res.json({
      demo: !live,
      url: live ? process.env.SUPABASE_URL : null,
      anonKey: live ? process.env.SUPABASE_ANON_KEY : null,
      photoLimit,
      maxBytes,
      adapter: process.env.FAIR_VALUE_URL && live ? "configured" : "simulation",
    }),
  );
  api.use(async (req, res, next) => {
    const token =
      (req.headers.authorization || "").replace(/^Bearer /i, "") ||
      (req.headers.cookie || "").match(/(?:^|; )fv_session=([^;]+)/)?.[1];
    if (token?.startsWith("fv_")) {
      const c = await one(
        db,
        "select * from api_clients where active and hash=$1",
        [hash(token)],
      );
      if (!c) fail(401, "API kaliti yaroqsiz");
      req.actor = { id: c.id, email: c.name, role: "client" };
    } else if (!live)
      req.actor = await one(db, "select * from users where id=$1", [demoId]);
    else {
      if (!token) fail(401, "Kirish talab qilinadi");
      const { data, error } = await sb.auth.getUser(token);
      if (error || !data.user) fail(401, "Sessiya tugagan");
      req.actor = await one(
        db,
        "insert into users(id,email) values($1,$2) on conflict(id) do update set email=excluded.email returning *",
        [data.user.id, data.user.email || data.user.id],
      );
      if (req.headers.authorization)
        res.cookie("fv_session", token, {
          httpOnly: true,
          secure: true,
          sameSite: "strict",
          maxAge: 3600000,
          path: "/api/v1",
        });
    }
    res.on("finish", () =>
      db
        .query(
          "insert into api_logs(actor,method,path,status) values($1,$2,$3,$4)",
          [req.actor.id, req.method, req.path.slice(0, 200), res.statusCode],
        )
        .catch(() => {}),
    );
    next();
  });
  api.post("/logout", (req, res) => {
    res.clearCookie("fv_session", { path: "/api/v1" });
    res.sendStatus(204);
  });
  api.get("/me", (req, res) => res.json(req.actor));
  api.get("/locations", async (req, res) => {
    const out = {};
    for (const k of ["regions", "cities", "districts", "neighborhoods"])
      out[k] = (await db.query("select * from " + k + " order by name")).rows;
    res.json(out);
  });
  api.post("/locations", async (req, res) => {
    admin(req);
    const v = z
      .object({
        district_id: z.uuid(),
        name: z.string().trim().min(1).max(240),
      })
      .parse(req.body);
    res
      .status(201)
      .json(
        await one(
          db,
          "insert into neighborhoods(district_id,name) values($1,$2) returning *",
          [v.district_id, v.name],
        ),
      );
  });
  api.get("/analogs", async (req, res) => {
    const q = listQuery.parse(
        Object.fromEntries(
          Object.entries(req.query).filter(([, v]) => v !== ""),
        ),
      ),
      clauses = [],
      args = [];
    if (req.actor.role === "client") clauses.push(apiVisible);
    else {
      clauses.push(q.archived === "true" ? "archived" : "not archived");
      if (q.mine === "true") {
        args.push(req.actor.id);
        clauses.push("owner_id=$1");
      }
    }
    function add(sql, v) {
      args.push(v);
      clauses.push(sql.replaceAll("?", "$" + args.length));
    }
    for (const k of [
      "district_id",
      "region_id",
      "city_id",
      "property_type",
      "transaction_type",
      "condition",
      "status",
      "currency",
      "neighborhood",
      "rooms",
      "floor",
    ])
      if (q[k] !== undefined) add(k + "=?", q[k]);
    for (const k of ["price", "area", "listing_date"])
      for (const [prefix, op] of [
        ["min", ">="],
        ["max", "<="],
      ])
        if (q[prefix + "_" + k] !== undefined)
          add(k + op + "?", q[prefix + "_" + k]);
    if (q.year) add("details->>'year'=?", q.year);
    if (q.q)
      add(
        "(address ilike ? or title ilike ? or ('FV-'||number) ilike ?)",
        "%" + String(q.q).slice(0, 160) + "%",
      );
    const filter = " from records where " + clauses.join(" and "),
      total = Number((await one(db, "select count(*) as n" + filter, args)).n);
    const { limit, page } = q;
    const order =
      {
        oldest: "created_at asc",
        area: "area desc",
        price: "currency,price asc",
      }[q.sort] || "created_at desc";
    res.json({
      total,
      page,
      limit,
      data: (
        await db.query(
          "select *" +
            filter +
            " order by " +
            order +
            ",id limit " +
            limit +
            " offset " +
            (page - 1) * limit,
          args,
        )
      ).rows,
    });
  });
  api.post("/analogs/search", async (req, res) =>
    res.json(
      await matchRecords(
        db,
        search.parse(req.body),
        !live && req.actor.role !== "client",
      ),
    ),
  );
  api.post("/analogs/export", async (req, res) => {
    const v = z
      .object({
        records: z
          .array(
            z.object({ id: z.uuid(), version: z.number().int().positive() }),
          )
          .length(3),
        send: z.boolean().default(false),
      })
      .parse(req.body);
    if (new Set(v.records.map((r) => r.id)).size !== 3)
      fail(400, "Uchta turli analog tanlang");
    const snapshot = await db.transaction(async (tx) => {
      const records = [];
      for (const item of v.records) {
        const row = await one(
          tx,
          "select data from versions where analog_id=$1 and version=$2",
          [item.id, item.version],
        );
        if (
          !row ||
          row.data.archived ||
          row.data.status !== "verified" ||
          (row.data.demo && (live || req.actor.role === "client"))
        )
          fail(422, "Analog eksport uchun yaroqsiz");
        records.push(row.data);
      }
      const requestKey = hash(
        JSON.stringify(v.records.map((r) => [r.id, r.version])),
      );
      const created = await one(
        tx,
        "insert into exports(data,request_key) values($1,$2) on conflict(request_key) do nothing returning id,data,created_at",
        [JSON.stringify({ api_version: "v1", records }), requestKey],
      );
      if (created)
        await tx.query(
          "insert into audit_logs(actor,action) values($1,'Eksport saqlandi')",
          [req.actor.email],
        );
      return (
        created ||
        one(tx, "select id,data,created_at from exports where request_key=$1", [
          requestKey,
        ])
      );
    });
    const mode = v.send ? await deliver(snapshot, live) : "snapshot";
    res.status(201).json({ ...snapshot, mode });
  });
  async function detail(req) {
    const id = z.uuid().parse(req.params.id),
      v = req.query.version;
    const r = v
      ? (
          await one(
            db,
            "select data from versions where analog_id=$1 and version=$2",
            [id, z.coerce.number().int().positive().parse(v)],
          )
        )?.data
      : await one(db, "select * from records where id=$1", [id]);
    if (
      !r ||
      (req.actor.role === "client" &&
        (r.archived || r.demo || r.status !== "verified"))
    )
      fail(404, "Analog topilmadi");
    return r;
  }
  api.get("/analogs/:id/photos", async (req, res) =>
    res.json((await detail(req)).photos),
  );
  api.get("/analogs/:id", async (req, res) => {
    const r = await detail(req);
    if (!req.query.version) {
      r.price_history = (
        await db.query(
          "select price,currency,at from price_history where analog_id=$1 order by at desc",
          [r.id],
        )
      ).rows;
      if (privileged(req.actor) || r.owner_id === req.actor.id)
        r.contact =
          (
            await one(db, "select contact from contacts where analog_id=$1", [
              r.id,
            ])
          )?.contact || "";
      if (privileged(req.actor))
        r.duplicates = (
          await db.query(
            "select id,title from records where id<>$1 and district_id=$2 and abs(area-$3)<2 and abs(price-$4)<1 and currency=$5 and (street=$6 or (abs(latitude-$7)<0.001 and abs(longitude-$8)<0.001)) limit 10",
            [
              r.id,
              r.district_id,
              r.area,
              r.price,
              r.currency,
              r.street,
              r.latitude,
              r.longitude,
            ],
          )
        ).rows;
    }
    res.json(r);
  });
  api.post("/analogs", async (req, res) => {
    currentUser(req);
    const v = record.parse(req.body);
    res
      .status(201)
      .json(
        await db.transaction((tx) =>
          writeRecord(tx, v, req.actor, null, { demo: !live }),
        ),
      );
  });
  api.patch("/analogs/:id", async (req, res) => {
    currentUser(req);
    const id = z.uuid().parse(req.params.id),
      { version, status, archived, ...patch } = req.body;
    res.json(
      await db.transaction(async (tx) => {
        const old = await one(tx, "select * from records where id=$1", [id]);
        if (!old) fail(404, "Analog topilmadi");
        if (!privileged(req.actor) && req.actor.id !== old.owner_id)
          fail(403, "Ruxsat yo‘q");
        if (version !== old.version) fail(409, "Versiya eskirgan");
        if (status !== undefined && !privileged(req.actor))
          fail(403, "Moderator huquqi kerak");
        const base = Object.fromEntries(
          Object.keys(record.shape)
            .filter((k) => k in old)
            .map((k) => [k, old[k]]),
        );
        const v = record.parse({
          ...base,
          listing_date: new Date(old.listing_date).toISOString().slice(0, 10),
          ...patch,
        });
        if (!("contact" in patch)) delete v.contact;
        return writeRecord(tx, v, req.actor, old, {
          status:
            status === undefined
              ? Object.keys(patch).length
                ? "pending"
                : old.status
              : z.enum(["verified", "pending", "rejected"]).parse(status),
          archived:
            archived === undefined ? old.archived : z.boolean().parse(archived),
        });
      }),
    );
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 0 },
  });
  api.post(
    "/media",
    (req, res, next) => {
      currentUser(req);
      next();
    },
    upload.single("file"),
    async (req, res) => {
      if (!req.file) fail(400, "Fayl kerak");
      let buf;
      try {
        const img = sharp(req.file.buffer, { limitInputPixels: 40000000 });
        const meta = await img.metadata();
        if (!["jpeg", "png", "webp"].includes(meta.format)) throw Error();
        buf = await img
          .rotate()
          .resize({
            width: 1800,
            height: 1800,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 82 })
          .toBuffer();
      } catch {
        fail(422, "JPEG, PNG yoki WebP surat kerak");
      }
      const id = randomUUID();
      if (live) {
        const { error } = await sb.storage
          .from(bucket)
          .upload(id, buf, { contentType: "image/webp" });
        if (error) fail(502, "Storage yuklash xatosi");
      } else {
        await fs.mkdir(dataDir + "/media", { recursive: true });
        await fs.writeFile(dataDir + "/media/" + id, buf);
      }
      await db.query("insert into objects(id,owner_id) values($1,$2)", [
        id,
        req.actor.id,
      ]);
      res.status(201).json({ url: "/api/v1/media/" + id });
    },
  );
  api.get("/media/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    if (
      req.actor.role === "client" &&
      !(await one(
        db,
        "select 1 from versions where data->>'status'='verified' and data->>'archived'='false' and data->>'demo'='false' and data->'photos' @> $1::jsonb limit 1",
        [JSON.stringify([{ url: "/api/v1/media/" + id }])],
      ))
    )
      fail(404, "Surat topilmadi");
    const media = await one(db, "select owner_id from objects where id=$1", [
      id,
    ]);
    if (!media) fail(404, "Surat topilmadi");
    if (
      req.actor.role === "user" &&
      media.owner_id !== req.actor.id &&
      !(await one(
        db,
        "select 1 from versions where data->'photos' @> $1::jsonb limit 1",
        [JSON.stringify([{ url: "/api/v1/media/" + id }])],
      ))
    )
      fail(404, "Surat topilmadi");
    if (live) {
      const { data, error } = await sb.storage
        .from(bucket)
        .createSignedUrl(id, 60);
      if (error) fail(502, "Storage xatosi");
      return res.redirect(data.signedUrl);
    }
    res.type("webp").sendFile(path.resolve(dataDir, "media", id));
  });
  api.get("/dashboard", async (req, res) => {
    currentUser(req);
    const summary = await one(
      db,
      "select count(*)::int as total,count(*) filter(where not archived)::int as active,count(*) filter(where created_at>=current_date)::int as today,count(*) filter(where status='pending' and not archived)::int as pending,count(*) filter(where status='verified' and not archived)::int as verified from analogs",
    );
    const groups = async (col) =>
      (
        await db.query(
          "select " +
            col +
            " as name,count(*)::int as count from records where not archived group by 1 order by 2 desc,1",
        )
      ).rows;
    res.json({
      ...summary,
      districts: await groups("district"),
      regions: await groups("region"),
      types: await groups("property_type"),
      prices: (
        await db.query(
          "select currency,avg(price_m2) as average from records where not archived group by currency",
        )
      ).rows,
      months: (
        await db.query(
          "select to_char(m,'YYYY-MM') as month,count(a.id)::int as count from generate_series(date_trunc('month',current_date)-interval '5 months',date_trunc('month',current_date),interval '1 month') m left join analogs a on date_trunc('month',a.created_at)=m group by m order by m",
        )
      ).rows,
      activity: (
        await db.query(
          "select l.*,a.title from audit_logs l left join analogs a on a.id=l.analog_id order by l.at desc limit 8",
        )
      ).rows,
    });
  });
  api.get("/admin", async (req, res) => {
    admin(req);
    res.json({
      users: (await db.query("select * from users order by email")).rows,
      clients: (await db.query("select id,name,active from api_clients")).rows,
      weights: (await one(db, "select value from settings where key='weights'"))
        .value,
      logs: (
        await db.query("select * from audit_logs order by at desc limit 50")
      ).rows,
    });
  });
  api.patch("/users/:id", async (req, res) => {
    admin(req);
    const id = z.uuid().parse(req.params.id);
    if (id === req.actor.id) fail(409, "O‘z rolingizni o‘zgartira olmaysiz");
    const u = await one(
      db,
      "update users set role=$1 where id=$2 returning *",
      [z.enum(["user", "moderator", "admin"]).parse(req.body.role), id],
    );
    if (!u) fail(404, "Topilmadi");
    res.json(u);
  });
  api.post("/clients", async (req, res) => {
    admin(req);
    const token = "fv_" + randomBytes(32).toString("hex");
    await db.query("insert into api_clients(name,hash) values($1,$2)", [
      z.string().trim().min(1).max(120).parse(req.body.name),
      hash(token),
    ]);
    res.status(201).json({ token });
  });
  api.delete("/clients/:id", async (req, res) => {
    admin(req);
    await db.query("update api_clients set active=false where id=$1", [
      z.uuid().parse(req.params.id),
    ]);
    res.sendStatus(204);
  });
  api.put("/weights", async (req, res) => {
    admin(req);
    const old = (
      await one(db, "select value from settings where key='weights'")
    ).value;
    const value = z
      .object(
        Object.fromEntries(
          Object.keys(old).map((k) => [k, z.number().min(0).max(100)]),
        ),
      )
      .strict()
      .parse(req.body);
    if (!Object.values(value).some(Boolean))
      fail(400, "Kamida bitta vazn musbat bo‘lishi kerak");
    await db.query("update settings set value=$1 where key='weights'", [
      JSON.stringify(value),
    ]);
    res.json(value);
  });
  api.use((req, res) =>
    res.status(404).json({ error: { message: "API yo‘li topilmadi" } }),
  );
  api.use((e, req, res, next) => {
    const status =
      e.status ||
      (e instanceof z.ZodError || e.code === "22P02"
        ? 400
        : e.code === "23505"
          ? 409
          : e.code === "LIMIT_FILE_SIZE"
            ? 413
            : 500);
    if (status === 500) console.error(e.message);
    res.status(status).json({
      error: {
        code: status,
        message:
          e instanceof z.ZodError
            ? e.issues.map((x) => x.path.join(".") + " " + x.message).join(", ")
            : status === 409
              ? "Takroriy yozuv yoki eskirgan versiya"
              : status === 500
                ? "Server xatosi"
                : e.message,
      },
    });
  });
  return app;
}
