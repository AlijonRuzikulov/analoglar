import { useState, useRef } from "react";
import { CloudUpload, Trash2, Star, Save } from "lucide-react";
import {
  Analog,
  Config,
  Locations,
  Photo,
  api,
  upload,
  types,
  navigate,
  fmt,
} from "./model";
import { Button, Heading, State, useLoad } from "./components/ui";
import { GeoMap } from "./components/Map";
export function Editor({
  id,
  loc,
  config,
}: {
  id?: string;
  loc: Locations;
  config: Config;
}) {
  const { data, error, reload } = useLoad(
    async () => (id ? api<Analog>("/analogs/" + id) : null),
    [id],
  );
  if (data === undefined) return <State error={error} retry={reload} />;
  return <Form old={data} loc={loc} config={config} />;
}
const util = [
  "Elektr",
  "Gaz",
  "Suv",
  "Kanalizatsiya",
  "Isitish",
  "Lift",
  "Avtoturargoh",
];
function Form({
  old,
  loc,
  config,
}: {
  old: Analog | null;
  loc: Locations;
  config: Config;
}) {
  const initial =
    loc.cities.find((x) => x.name === "Toshkent") || loc.cities[0];
  const [f, update] = useState<Record<string, any>>({
    ...{
      region_id: initial.region_id,
      city_id: initial.id,
      district_id: loc.districts.find((d) => d.region_id === initial.region_id)
        ?.id,
      property_type: "apartment",
      transaction_type: "sale",
      currency: "USD",
      condition: "Yaxshi",
      price_type: "asking",
      listing_date: new Date().toISOString().slice(0, 10),
      collection_date: new Date().toISOString().slice(0, 10),
    },
    ...old,
    ...old?.details,
    ...old?.extra,
    ...(old ? { listing_date: old.listing_date.slice(0, 10) } : {}),
  });
  const [photos, setPhotos] = useState<Photo[]>(old?.photos || []),
    [progress, advance] = useState(""),
    [msg, note] = useState(""),
    [saving, save] = useState(false),
    [drag, setDrag] = useState(-1);
  const uploading = useRef(false);
  const set = (k: string, v: any) => update((p) => ({ ...p, [k]: v }));
  const field = (k: string, t: string, type = "text", required = false) => (
    <label key={k}>
      {t}
      {required ? " *" : ""}
      <input
        type={type}
        required={required}
        value={f[k] ?? ""}
        step={type === "number" ? "any" : undefined}
        onChange={(e) => set(k, e.target.value)}
      />
    </label>
  );
  const select = (
    k: string,
    t: string,
    items: [string, string][],
    change?: (v: string) => void,
  ) => (
    <label>
      {t} *
      <select
        required
        value={f[k] || ""}
        onChange={(e) =>
          change ? change(e.target.value) : set(k, e.target.value)
        }
      >
        <option value="">Tanlang</option>
        {items.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  async function addFiles(files: File[]) {
    if (uploading.current || !files.length) return;
    note("");
    if (files.length + photos.length > config.photoLimit) {
      note("Suratlar limiti: " + config.photoLimit);
      return;
    }
    uploading.current = true;
    try {
      for (const file of files) {
        if (
          !["image/jpeg", "image/webp", "image/png"].includes(file.type) ||
          file.size > config.maxBytes
        )
          throw Error("Fayl turi yoki hajmi mos kelmaydi");
        const p = await upload(file, (n) =>
          advance(file.name + " · " + n + "%"),
        );
        setPhotos((x) => [...x, p]);
      }
    } catch (e: any) {
      note(e.message);
    } finally {
      uploading.current = false;
      advance("");
    }
  }
  function move(from: number, to: number) {
    setPhotos((ps) => {
      const out = [...ps];
      out.splice(to, 0, out.splice(from, 1)[0]);
      return out;
    });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (uploading.current) return;
    save(true);
    note("");
    try {
      const land = f.property_type === "land",
        details: Record<string, unknown> = { utilities: f.utilities || [] };
      for (const k of [
        "living_area",
        "land_area",
        "floors",
        "year",
        "material",
      ])
        if (f[k] && (k === "land_area" || !land))
          details[k] = k === "material" ? f[k] : +f[k];
      const body = {
        ...Object.fromEntries(
          [
            "title",
            "property_type",
            "transaction_type",
            "region_id",
            "city_id",
            "district_id",
            "neighborhood",
            "street",
            "house",
            "condition",
            "currency",
            "listing_date",
          ].map((k) => [k, f[k]]),
        ),
        latitude: +f.latitude,
        longitude: +f.longitude,
        price: +f.price,
        area: +f.area,
        rooms: !land && f.rooms ? +f.rooms : null,
        floor: !land && f.floor != null && f.floor !== "" ? +f.floor : null,
        contact: f.contact || "",
        source_url: f.source_url || null,
        details,
        extra: {
          description: f.description || "",
          comments: f.comments || "",
          collection_date: f.collection_date,
          negotiable: !!f.negotiable,
          price_type: f.price_type,
          ...(f.platform ? { platform: f.platform } : {}),
        },
        photos,
        ...(old ? { version: old.version } : {}),
      };
      navigate(
        (
          await api(
            "/analogs" + (old ? "/" + old.id : ""),
            old ? "PATCH" : "POST",
            body,
          )
        ).id,
      );
    } catch (e: any) {
      note(e.message);
    } finally {
      save(false);
    }
  }
  return (
    <>
      <Heading
        title={old ? "Analogni tahrirlash" : "Yangi analog qo‘shish"}
        sub="Obyekt ma’lumotlari, manbasi va fotosuratlari"
      />
      <form className="editor" onSubmit={submit}>
        <section className="panel">
          <h2>Umumiy ma’lumotlar</h2>
          <div className="formgrid">
            {select("property_type", "Obyekt turi", Object.entries(types))}
            {select("transaction_type", "Bitim turi", [
              ["sale", "Sotuv"],
              ["rent", "Ijara"],
            ])}
            {field("title", "Obyekt nomi", "text", true)}
            <label className="full">
              Tavsif
              <textarea
                value={f.description || ""}
                onChange={(e) => set("description", e.target.value)}
              />
            </label>
          </div>
        </section>
        <section className="panel">
          <h2>Manzil va joylashuv</h2>
          <div className="formgrid">
            {select(
              "region_id",
              "Hudud",
              loc.regions.map((x) => [x.id, x.name]),
              (v) =>
                update((p) => ({
                  ...p,
                  region_id: v,
                  city_id: "",
                  district_id: "",
                })),
            )}
            {select(
              "district_id",
              "Tuman",
              loc.districts
                .filter((x) => x.region_id === f.region_id)
                .map((x) => [x.id, x.name]),
              (v) => update((p) => ({ ...p, district_id: v, city_id: "" })),
            )}
            {select(
              "city_id",
              "Shahar",
              loc.cities
                .filter(
                  (x) =>
                    x.region_id === f.region_id &&
                    (!x.district_id || x.district_id === f.district_id),
                )
                .map((x) => [x.id, x.name]),
            )}
            {field("neighborhood", "Mahalla", "text", true)}
            {field("street", "Ko‘cha", "text", true)}
            {field("house", "Uy raqami", "text", true)}
            {field("latitude", "Kenglik", "number", true)}
            {field("longitude", "Uzunlik", "number", true)}
          </div>
          <GeoMap
            point={
              f.latitude &&
              f.longitude &&
              Math.abs(+f.latitude) <= 90 &&
              Math.abs(+f.longitude) <= 180
                ? [+f.latitude, +f.longitude]
                : undefined
            }
            onPick={(latitude, longitude) =>
              update((p) => ({ ...p, latitude, longitude }))
            }
          />
        </section>
        <section className="panel">
          <h2>Obyekt xususiyatlari</h2>
          <div className="formgrid">
            {field("area", "Umumiy maydon (m²)", "number", true)}
            {f.property_type !== "land" && (
              <>
                {field("living_area", "Foydali maydon (m²)", "number")}
                {field("rooms", "Xonalar soni", "number")}
                {field("floor", "Qavat", "number")}
                {field("floors", "Jami qavatlar", "number")}
                {field("year", "Qurilgan yil", "number")}
                {field("material", "Qurilish materiali")}
              </>
            )}
            {["land", "house"].includes(f.property_type) &&
              field("land_area", "Yer maydoni (m²)", "number")}
            {field("condition", "Obyekt holati", "text", true)}
          </div>
          <div className="checks">
            {util.map((u) => (
              <label key={u}>
                <input
                  type="checkbox"
                  checked={(f.utilities || []).includes(u)}
                  onChange={(e) =>
                    set(
                      "utilities",
                      e.target.checked
                        ? [...(f.utilities || []), u]
                        : f.utilities.filter((a: string) => a !== u),
                    )
                  }
                />
                {u}
              </label>
            ))}
          </div>
        </section>
        <section className="panel">
          <h2>Narx va manba</h2>
          <div className="formgrid">
            {field("price", "Umumiy narx", "number", true)}
            {select("currency", "Valyuta", [
              ["USD", "USD"],
              ["UZS", "UZS"],
            ])}
            {select("price_type", "Narx turi", [
              ["asking", "Taklif narxi"],
              ["transaction", "Bitim narxi"],
            ])}
            {field("source_url", "E’lon havolasi", "url")}
            {field("platform", "Manba platformasi")}
            {field("listing_date", "E’lon sanasi", "date", true)}
            {field("collection_date", "Yig‘ilgan sana", "date", true)}
            {field("contact", "Sotuvchi kontakti (cheklangan)")}
            {field("comments", "Qo‘shimcha izoh")}
          </div>
          <div className="checks">
            <label>
              <input
                type="checkbox"
                checked={!!f.negotiable}
                onChange={(e) => set("negotiable", e.target.checked)}
              />
              Kelishiladi
            </label>
            <strong>
              {f.area && f.price ? fmt(f.price / f.area) : "—"} {f.currency} /
              m²
            </strong>
          </div>
        </section>
        <section className="panel">
          <h2>Fotosuratlar</h2>
          <label
            className="dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              addFiles(Array.from(e.dataTransfer.files));
            }}
          >
            <CloudUpload />
            <strong>Suratlarni tanlang yoki shu yerga tashlang</strong>
            <small>
              JPEG, PNG, WebP · {config.maxBytes / 1048576} MB ·{" "}
              {config.photoLimit} tagacha
            </small>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={saving || !!progress}
              onChange={(e) => addFiles(Array.from(e.target.files || []))}
            />
          </label>
          {progress && <p role="status">{progress}</p>}
          <div className="photoeditor">
            {photos.map((p, i) => (
              <div
                key={p.url}
                draggable
                onDragStart={() => setDrag(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag >= 0) move(drag, i);
                  setDrag(-1);
                }}
              >
                <img src={p.url} alt={p.description || "Surat"} />
                <input
                  aria-label="Surat tavsifi"
                  placeholder="Surat tavsifi"
                  value={p.description}
                  onChange={(e) =>
                    setPhotos((ps) =>
                      ps.map((v, j) =>
                        j === i ? { ...v, description: e.target.value } : v,
                      ),
                    )
                  }
                />
                <div className="actions">
                  <Button type="button" onClick={() => move(i, 0)}>
                    <Star size={12} />
                    {i === 0 ? "Muqova" : "Muqova qilish"}
                  </Button>
                  <Button
                    type="button"
                    aria-label="Suratni o‘chirish"
                    onClick={() =>
                      setPhotos((ps) => ps.filter((_, j) => j !== i))
                    }
                  >
                    <Trash2 size={12} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
        {msg && (
          <p role="alert" className="notice">
            {msg}
          </p>
        )}
        <Button
          className="primary"
          type="submit"
          disabled={saving || !!progress}
        >
          <Save size={16} />
          {saving ? "Saqlanmoqda…" : "Analogni saqlash"}
        </Button>
      </form>
    </>
  );
}
