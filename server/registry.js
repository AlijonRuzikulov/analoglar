import { fail } from "./schema.js";
export async function one(db, sql, args = []) {
  return (await db.query(sql, args)).rows[0];
}
export async function writeRecord(tx, input, actor, old = null, opts = {}) {
  const valid = await one(
    tx,
    "select c.id from cities c join districts d on d.region_id=c.region_id where c.id=$1 and d.id=$2 and c.region_id=$3 and (c.district_id is null or c.district_id=d.id)",
    [input.city_id, input.district_id, input.region_id],
  );
  if (!valid) fail(400, "Manzil hududlari mos kelmaydi");
  for (const p of input.photos) {
    if (old?.photos.some((x) => x.url === p.url) || opts.seed) continue;
    const match = /^\/api\/v1\/media\/([0-9a-f-]{36})$/.exec(p.url);
    if (
      !match ||
      !(await one(tx, "select id from objects where id=$1 and owner_id=$2", [
        match[1],
        actor.id,
      ]))
    )
      fail(400, "Surat fayli topilmadi");
  }
  const n = await one(
    tx,
    "insert into neighborhoods(district_id,name) values($1,$2) on conflict(district_id,name) do update set name=excluded.name returning id",
    [input.district_id, input.neighborhood],
  );
  const fields = {
    city_id: input.city_id,
    neighborhood_id: n.id,
    title: input.title,
    property_type: input.property_type,
    transaction_type: input.transaction_type,
    street: input.street,
    house: input.house,
    latitude: input.latitude,
    longitude: input.longitude,
    price: input.price,
    currency: input.currency,
    source_url: input.source_url,
    listing_date: input.listing_date,
    extra: JSON.stringify(input.extra),
    status: opts.status || "pending",
    archived: opts.archived ?? false,
  };
  const names = Object.keys(fields),
    args = Object.values(fields);
  let id;
  if (old) {
    id = old.id;
    const changed = await one(
      tx,
      "update analogs set " +
        names.map((k, i) => k + "=$" + (i + 1)).join(",") +
        ",version=version+1,updated_at=now() where id=$" +
        (args.length + 1) +
        " and version=$" +
        (args.length + 2) +
        " returning id",
      [...args, id, old.version],
    );
    if (!changed) fail(409, "Yozuv versiyasi o‘zgargan");
  } else {
    names.push("owner_id", "demo", "created_at", "updated_at");
    args.push(
      actor.id,
      !!opts.demo,
      opts.at || new Date(),
      opts.at || new Date(),
    );
    id = (
      await one(
        tx,
        "insert into analogs(" +
          names.join(",") +
          ") values(" +
          args.map((_, i) => "$" + (i + 1)).join(",") +
          ") returning id",
        args,
      )
    ).id;
  }
  await tx.query(
    "insert into characteristics values($1,$2,$3,$4,$5,$6) on conflict(analog_id) do update set area=excluded.area,rooms=excluded.rooms,floor=excluded.floor,condition=excluded.condition,details=excluded.details",
    [
      id,
      input.area,
      input.rooms,
      input.floor,
      input.condition,
      JSON.stringify(input.details),
    ],
  );
  if (input.contact !== undefined)
    await tx.query(
      "insert into contacts values($1,$2) on conflict(analog_id) do update set contact=excluded.contact",
      [id, input.contact],
    );
  await tx.query("delete from photos where analog_id=$1", [id]);
  for (const [pos, p] of input.photos.entries())
    await tx.query("insert into photos values($1,$2,$3,$4)", [
      id,
      pos,
      p.url,
      p.description,
    ]);
  if (!old || old.price !== input.price || old.currency !== input.currency)
    await tx.query(
      "insert into price_history(analog_id,price,currency,at) values($1,$2,$3,$4)",
      [id, input.price, input.currency, opts.at || new Date()],
    );
  if (opts.status && opts.status !== old?.status)
    await tx.query(
      "insert into verification(analog_id,reviewer,status) values($1,$2,$3)",
      [id, actor.id, opts.status],
    );
  const data = await one(tx, "select * from records where id=$1", [id]);
  await tx.query("insert into versions values($1,$2,$3)", [
    id,
    data.version,
    JSON.stringify(data),
  ]);
  await tx.query(
    "insert into audit_logs(actor,action,analog_id,at) values($1,$2,$3,$4)",
    [actor.email, old ? "Yangilandi" : "Qo‘shildi", id, opts.at || new Date()],
  );
  return data;
}
export async function matchRecords(db, s, allowDemo) {
  const params = [
    s.longitude,
    s.latitude,
    s.city_id,
    s.region_id,
    s.district_id,
    s.property_type,
    s.transaction_type,
    s.max_age,
    allowDemo,
  ];
  const base =
    " from analogs a join records r on r.id=a.id cross join (select st_setsrid(st_makepoint($1,$2),4326)::geography as pt) p where r.city_id=$3 and r.region_id=$4 and r.district_id=$5 and r.property_type=$6 and r.transaction_type=$7 and r.listing_date between current_date-$8::int and current_date and r.status='verified' and not r.archived and ($9 or not r.demo)";
  const weights = (
    await one(db, "select value from settings where key='weights'")
  ).value;
  const steps = [500, 1000, 2000, 3000, 5000, "district"];
  let matches = [],
    radius = 500;
  for (const step of steps) {
    radius = step;
    const rows = (
      await db.query(
        "select r.*,round(st_distance(a.point,p.pt))::int as distance_m" +
          base +
          (step === "district" ? "" : " and st_dwithin(a.point,p.pt,$10)"),
        step === "district" ? params : [...params, step],
      )
    ).rows;
    matches = rows
      .map((r) => {
        const terms = {
          distance: 1 / (1 + r.distance_m / 1000),
          area: Math.min(r.area, s.area) / Math.max(r.area, s.area),
          rooms: s.rooms != null && s.rooms === r.rooms ? 1 : 0,
          neighborhood: s.neighborhood === r.neighborhood ? 1 : 0,
          floor: s.floor != null && s.floor === r.floor ? 1 : 0,
          condition: s.condition === r.condition ? 1 : 0,
          material: s.material && s.material === r.details.material ? 1 : 0,
          freshness:
            1 /
            (1 +
              Math.max(0, Date.now() - new Date(r.listing_date).getTime()) /
                86400000 /
                90),
        };
        const sum = Object.values(weights).reduce((a, b) => a + b, 0);
        return {
          ...r,
          similarity: Math.round(
            (100 *
              Object.entries(terms).reduce(
                (t, [k, v]) => t + weights[k] * v,
                0,
              )) /
              sum,
          ),
          reasons: [
            "Obyekt turi",
            "Bitim turi",
            "Bir tuman",
            ...(terms.area >= 0.85 ? ["Yaqin maydon"] : []),
            ...(terms.rooms ? ["Xonalar soni"] : []),
          ],
        };
      })
      .sort(
        (a, b) =>
          b.similarity - a.similarity ||
          a.distance_m - b.distance_m ||
          a.id.localeCompare(b.id),
      )
      .slice(0, s.limit);
    if (matches.length >= s.limit || step === s.max_radius) break;
  }
  return {
    data: matches,
    radius,
    expanded: radius !== 500,
    boundary: "district",
    requested: s.limit,
  };
}
