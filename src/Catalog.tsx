import { useState } from "react";
import {
  Grid2X2,
  List,
  Map,
  SlidersHorizontal,
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  Archive,
  Images,
  Pencil,
  ArrowLeft,
  Check,
  X,
} from "lucide-react";
import {
  Analog,
  api,
  fmt,
  go,
  Locations,
  navigate,
  types,
  statuses,
  date,
  User,
  allRecords,
  ageDays,
} from "./model";
import {
  Heading,
  Button,
  State,
  useLoad,
  PropertyCard,
  Badge,
} from "./components/ui";
import { GeoMap } from "./components/Map";
export function Catalog({
  mode,
  locations,
  initial = "",
}: {
  mode: string;
  locations: Locations;
  initial?: string;
}) {
  const [view, setView] = useState(mode === "map" ? "map" : "grid"),
    [filters, update] = useState<Record<string, string>>({ q: initial }),
    [more, toggle] = useState(false),
    [page, paginate] = useState(1);
  const set = (k: string, v: string) => {
    update((p) => ({
      ...p,
      [k]: v,
      ...(k === "region_id" ? { district_id: "", city_id: "" } : {}),
    }));
    paginate(1);
  };
  const query = new URLSearchParams({
    ...filters,
    mine: String(mode === "mine"),
    archived: String(mode === "archive"),
  }).toString();
  const { data, error, reload } = useLoad(
    async () =>
      view === "map"
        ? { data: await allRecords(query), total: 0 }
        : await api<{ data: Analog[]; total: number }>(
            "/analogs?" + query + "&limit=9&page=" + page,
          ),
    [query, page, view],
  );
  const opts = (k: string, label: string, items: [string, string][]) => (
    <label>
      {label}
      <select value={filters[k] || ""} onChange={(e) => set(k, e.target.value)}>
        <option value="">Barchasi</option>
        {items.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <Heading
        title={
          (
            {
              mine: "Mening analoglarim",
              archive: "Arxiv",
              map: "Interaktiv xarita",
            } as Record<string, string>
          )[mode] || "Barcha analoglar"
        }
        sub="Ko‘chmas mulk obyektlarini izlash va boshqarish"
        action={
          <Button className="primary" onClick={() => go("add")}>
            <Plus size={16} />
            Analog qo‘shish
          </Button>
        }
      />
      <section className="panel filter">
        <div className="toolbar">
          <div className="searchbox">
            <Search size={16} />
            <input
              aria-label="Qidirish"
              placeholder="Manzil, nom yoki ID bo‘yicha qidirish"
              value={filters.q}
              onChange={(e) => set("q", e.target.value)}
            />
          </div>
          <Button onClick={() => toggle(!more)}>
            <SlidersHorizontal size={15} />
            Filtrlar
          </Button>
          <div className="seg">
            {[
              [Grid2X2, "grid", "Kartalar"],
              [List, "table", "Jadval"],
              [Map, "map", "Xarita"],
            ].map(([I, v, t]: any) => (
              <button
                title={t}
                aria-label={t}
                key={v}
                className={view === v ? "sel" : ""}
                onClick={() => setView(v)}
              >
                <I size={17} />
              </button>
            ))}
          </div>
        </div>
        {more && (
          <div className="formgrid">
            {opts(
              "region_id",
              "Viloyat",
              locations.regions.map((x) => [x.id, x.name]),
            )}
            {opts(
              "city_id",
              "Shahar",
              locations.cities
                .filter(
                  (x) =>
                    !filters.region_id || x.region_id === filters.region_id,
                )
                .map((x) => [x.id, x.name]),
            )}
            {opts(
              "district_id",
              "Tuman",
              locations.districts
                .filter(
                  (x) =>
                    !filters.region_id || x.region_id === filters.region_id,
                )
                .map((x) => [x.id, x.name]),
            )}
            {opts("property_type", "Obyekt turi", Object.entries(types))}
            {opts("status", "Holat", Object.entries(statuses))}
            {opts("currency", "Valyuta", [
              ["USD", "USD"],
              ["UZS", "UZS"],
            ])}
            {[
              ["neighborhood", "Mahalla"],
              ["min_price", "Narx dan"],
              ["max_price", "Narx gacha"],
              ["min_area", "Maydon dan"],
              ["max_area", "Maydon gacha"],
              ["rooms", "Xonalar"],
              ["floor", "Qavat"],
              ["condition", "Ta’mir"],
              ["year", "Qurilgan yil"],
              ["min_listing_date", "Sana dan"],
              ["max_listing_date", "Sana gacha"],
            ].map(([k, t]) => (
              <label key={k}>
                {t}
                <input
                  value={filters[k] || ""}
                  type={
                    k.includes("date")
                      ? "date"
                      : ["condition", "neighborhood"].includes(k)
                        ? "text"
                        : "number"
                  }
                  onChange={(e) => set(k, e.target.value)}
                />
              </label>
            ))}
            <Button
              onClick={() => {
                update({ q: "" });
                paginate(1);
              }}
            >
              Filtrlarni tozalash
            </Button>
          </div>
        )}
      </section>
      {!data ? (
        <State error={error} retry={reload} />
      ) : (
        <>
          <div className="results">
            <b>{view === "map" ? data.data.length : data.total} ta analog</b>
            <select
              aria-label="Saralash"
              value={filters.sort || ""}
              onChange={(e) => set("sort", e.target.value)}
            >
              <option value="">Eng yangi</option>
              <option value="oldest">Eng eski</option>
              <option value="area">Maydon bo‘yicha</option>
              <option value="price">Valyuta va narx bo‘yicha</option>
            </select>
          </div>
          {!data.data.length ? (
            <div className="empty">Analog topilmadi</div>
          ) : view === "map" ? (
            <GeoMap rows={data.data} />
          ) : view === "grid" ? (
            <div className="cards">
              {data.data.map((r) => (
                <PropertyCard key={r.id} r={r} />
              ))}
            </div>
          ) : (
            <div className="panel scroll">
              <table>
                <thead>
                  <tr>
                    {["Analog", "Manzil", "Maydon", "Narx", "Holat"].map(
                      (t) => (
                        <th key={t}>{t}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.data.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <button className="link" onClick={() => navigate(r.id)}>
                          {r.title}
                        </button>
                        <small>FV-{r.number}</small>
                      </td>
                      <td>{r.address}</td>
                      <td>{r.area} m²</td>
                      <td>
                        {fmt(r.price)} {r.currency}
                      </td>
                      <td>
                        <Badge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {view !== "map" && data.total > 9 && (
            <div className="pagination">
              <Button disabled={page === 1} onClick={() => paginate(page - 1)}>
                <ChevronLeft />
              </Button>
              {page} / {Math.ceil(data.total / 9)}
              <Button
                disabled={page * 9 >= data.total}
                onClick={() => paginate(page + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
export function Detail({ id, user }: { id: string; user: User }) {
  const {
    data: r,
    error,
    reload,
  } = useLoad(() => api<Analog>("/analogs/" + id), [id]);
  const [index, set] = useState(0),
    [full, zoom] = useState(false),
    [msg, note] = useState(""),
    [busy, wait] = useState(false);
  if (!r) return <State error={error} retry={reload} />;
  const can =
    user.role === "admin" ||
    user.role === "moderator" ||
    r.owner_id === user.id;
  async function patch(p: object) {
    wait(true);
    try {
      await api("/analogs/" + id, "PATCH", { version: r!.version, ...p });
      reload();
    } catch (e: any) {
      note(e.message);
    } finally {
      wait(false);
    }
  }
  const photo = r.photos[index];
  return (
    <>
      <Button onClick={() => go("all")}>
        <ArrowLeft size={15} />
        Analoglar
      </Button>
      <Heading
        title={r.title}
        sub={r.address}
        action={<Badge status={r.status} />}
      />
      <div className="detailGrid">
        <section className="panel">
          {photo ? (
            <>
              <button className="cover" onClick={() => zoom(true)}>
                <img alt={photo.description || r.title} src={photo.url} />
                <Images />
              </button>
              <div className="thumbs">
                {r.photos.map((p, i) => (
                  <button
                    key={i}
                    onClick={() => set(i)}
                    className={index === i ? "chosen" : ""}
                  >
                    <img
                      src={p.url}
                      alt={p.description || "Surat " + (i + 1)}
                    />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p>Surat mavjud emas</p>
          )}
          <h2>Tavsif</h2>
          <p>{r.extra.description || "Kiritilmagan"}</p>
          <GeoMap point={[r.latitude, r.longitude]} />
        </section>
        <section className="panel">
          <div className="caption">
            FV-{r.number} · v{r.version} {r.demo && "· Demo yozuv"}
          </div>
          <h1>
            {fmt(r.price)} <small>{r.currency}</small>
          </h1>
          <p>
            {fmt(r.price_m2)} {r.currency} / m²
          </p>
          <dl>
            {Object.entries({
              "Obyekt turi": types[r.property_type],
              Bitim: r.transaction_type === "sale" ? "Sotuv" : "Ijara",
              Maydon: r.area + " m²",
              Xonalar: r.rooms,
              Qavat: r.floor,
              Holat: r.condition,
              Manba: r.extra.platform,
              "E’lon sanasi": date(r.listing_date),
              "Ma’lumot yoshi": ageDays(r.listing_date) + " kun",
              Yaratildi: date(r.created_at),
              Yangilandi: date(r.updated_at),
              Aloqa: r.contact,
              ...r.details,
              ...Object.fromEntries(
                Object.entries(r.extra).filter(
                  ([k]) => !["description", "platform"].includes(k),
                ),
              ),
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>
                  {Array.isArray(v) ? v.join(", ") : String(v ?? "—") || "—"}
                </dd>
              </div>
            ))}
          </dl>
          {r.source_url && (
            <a href={r.source_url} target="_blank" rel="noreferrer">
              Manba e’lonini ochish ↗
            </a>
          )}
          <h3>Narxlar tarixi</h3>
          {r.price_history?.map((p, i) => (
            <p key={i}>
              {date(p.at)} · {fmt(p.price)} {p.currency}
            </p>
          ))}
          {r.duplicates?.map((x) => (
            <Button key={x.id} onClick={() => navigate(x.id)}>
              Ehtimoliy dublikat · {x.title}
            </Button>
          ))}
          {can && (
            <div className="actions">
              <Button onClick={() => go("edit/" + id)}>
                <Pencil size={14} />
                Tahrirlash
              </Button>
              <Button
                disabled={busy}
                onClick={() => patch({ archived: !r.archived })}
              >
                <Archive size={14} />
                {r.archived ? "Tiklash" : "Arxivlash"}
              </Button>
            </div>
          )}
          {["moderator", "admin"].includes(user.role) && (
            <div className="actions">
              <Button
                disabled={busy || r.status === "verified"}
                onClick={() => patch({ status: "verified" })}
              >
                <Check size={14} />
                Tasdiqlash
              </Button>
              <Button
                disabled={busy || r.status === "rejected"}
                onClick={() => patch({ status: "rejected" })}
              >
                Rad etish
              </Button>
            </div>
          )}
          {msg && <p role="alert">{msg}</p>}
        </section>
      </div>
      {full && photo && (
        <div
          role="dialog"
          aria-modal="true"
          className="lightbox"
          onKeyDown={(e) => e.key === "Escape" && zoom(false)}
        >
          <Button autoFocus onClick={() => zoom(false)}>
            <X />
            Yopish
          </Button>
          <img src={photo.url} alt={photo.description || r.title} />
          <div>
            <Button
              onClick={() =>
                set((index + r.photos.length - 1) % r.photos.length)
              }
            >
              <ChevronLeft />
            </Button>{" "}
            {index + 1} / {r.photos.length}{" "}
            <Button onClick={() => set((index + 1) % r.photos.length)}>
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
