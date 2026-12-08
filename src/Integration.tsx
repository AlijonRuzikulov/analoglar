import { useState } from "react";
import { ArrowUpRight, RefreshCw, Search, Send } from "lucide-react";
import { Analog, Config, Locations, api, fmt, types } from "./model";
import { Button, Heading } from "./components/ui";
export function Integration({
  loc,
  config,
}: {
  loc: Locations;
  config: Config;
}) {
  const city = loc.cities.find((x) => x.name === "Toshkent") || loc.cities[0],
    district =
      loc.districts.find(
        (x) => x.region_id === city.region_id && x.name === "Sergeli",
      ) || loc.districts[0];
  const [s, set] = useState<any>({
    region_id: city.region_id,
    city_id: city.id,
    district_id: district.id,
    latitude: 41.225,
    longitude: 69.222,
    area: 75,
    rooms: 3,
    floor: 3,
    property_type: "apartment",
    transaction_type: "sale",
    max_radius: "district",
    max_age: 365,
    limit: 8,
  });
  const [candidates, pool] = useState<Analog[]>([]),
    [ids, choose] = useState<string[]>([]),
    [message, note] = useState(""),
    [busy, wait] = useState(false);
  const update = (patch: any) => {
    set({ ...s, ...patch });
    pool([]);
    choose([]);
    note("");
  };
  async function run(e: React.FormEvent) {
    e.preventDefault();
    wait(true);
    try {
      const result = await api("/analogs/search", "POST", s);
      pool(result.data);
      choose(result.data.slice(0, 3).map((x: Analog) => x.id));
      note(
        result.data.length +
          " ta mos analog · " +
          (result.expanded ? "Qidiruv kengaytirildi · " : "") +
          (result.radius === "district" ? "Butun tuman" : result.radius + " m"),
      );
    } catch (e: any) {
      note(e.message);
    } finally {
      wait(false);
    }
  }
  const selected = ids.map((id) => candidates.find((r) => r.id === id)!);
  async function send() {
    wait(true);
    try {
      const r = await api("/analogs/export", "POST", {
        records: selected.map(({ id, version }) => ({ id, version })),
        send: true,
      });
      note(
        (r.mode === "simulation"
          ? "Sinov eksporti saqlandi"
          : "Fair Value qabul qildi") +
          " · " +
          r.id,
      );
    } catch (e: any) {
      note(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Heading
        title="API integratsiyasi"
        sub="Baholash obyekti uchun uchta analogni tanlash va eksport qilish"
        action={
          <a className="btn" href="/openapi.json" target="_blank">
            OpenAPI <ArrowUpRight size={14} />
          </a>
        }
      />
      <form className="panel" onSubmit={run}>
        <h2>Baholash obyekti</h2>
        <fieldset disabled={busy}>
          <div className="formgrid">
            <label>
              Hudud
              <select
                value={s.region_id}
                onChange={(e) =>
                  update({
                    region_id: e.target.value,
                    city_id: "",
                    district_id: "",
                  })
                }
              >
                {loc.regions.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tuman
              <select
                required
                value={s.district_id}
                onChange={(e) =>
                  update({ district_id: e.target.value, city_id: "" })
                }
              >
                <option value="">Tanlang</option>
                {loc.districts
                  .filter((x) => x.region_id === s.region_id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Shahar
              <select
                required
                value={s.city_id}
                onChange={(e) => update({ city_id: e.target.value })}
              >
                <option value="">Tanlang</option>
                {loc.cities
                  .filter(
                    (x) =>
                      x.region_id === s.region_id &&
                      (!x.district_id || x.district_id === s.district_id),
                  )
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            </label>
            {Object.entries({
              latitude: "Kenglik",
              longitude: "Uzunlik",
              area: "Maydon (m²)",
              rooms: "Xonalar",
              floor: "Qavat",
              max_age: "E’lon yoshi (kun)",
            }).map(([k, t]) => (
              <label key={k}>
                {t}
                <input
                  required
                  type="number"
                  step="any"
                  value={s[k]}
                  onChange={(e) =>
                    update({
                      [k]: e.target.value === "" ? "" : +e.target.value,
                    })
                  }
                />
              </label>
            ))}
            <label>
              Obyekt turi
              <select
                value={s.property_type}
                onChange={(e) => update({ property_type: e.target.value })}
              >
                {Object.entries(types).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bitim
              <select
                value={s.transaction_type}
                onChange={(e) => update({ transaction_type: e.target.value })}
              >
                <option value="sale">Sotuv</option>
                <option value="rent">Ijara</option>
              </select>
            </label>
            <label>
              Maksimal radius
              <select
                value={s.max_radius}
                onChange={(e) =>
                  update({
                    max_radius:
                      e.target.value === "district"
                        ? "district"
                        : +e.target.value,
                  })
                }
              >
                {[500, 1000, 2000, 3000, 5000, "district"].map((v) => (
                  <option key={v} value={v}>
                    {v === "district" ? "Butun tuman" : v + " m"}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Button className="primary">
            <Search size={16} />
            Analoglarni topish
          </Button>
        </fieldset>
      </form>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <section className="comparison">
        <div className="panel subject">
          <small>Baholash obyekti</small>
          <h2>{types[s.property_type]}</h2>
          <p>{loc.districts.find((x) => x.id === s.district_id)?.name}</p>
          <strong>{s.area} m²</strong>
          <p>
            {s.rooms} xona · {s.floor}-qavat
          </p>
        </div>
        {[0, 1, 2].map((i) => {
          const r = selected[i];
          return (
            <div className="panel" key={i}>
              <small>Analog {i + 1}</small>
              {r ? (
                <>
                  {r.main_photo_url && (
                    <img
                      className="previewPhoto"
                      src={r.main_photo_url}
                      alt={r.title}
                    />
                  )}
                  <div className="miniPhotos">
                    {r.photos.slice(1).map((p, j) => (
                      <img key={j} src={p.url} alt={p.description} />
                    ))}
                  </div>
                  <h3>{r.title}</h3>
                  <p>{r.address}</p>
                  <b>
                    {fmt(r.price)} {r.currency}
                  </b>
                  <p>
                    {r.distance_m} m · Moslik {r.similarity}%
                  </p>
                  {r.source_url && (
                    <a target="_blank" rel="noreferrer" href={r.source_url}>
                      Manba ↗
                    </a>
                  )}
                  <label>
                    Analogni almashtirish
                    <select
                      disabled={busy}
                      value={r.id}
                      onChange={(e) =>
                        choose(
                          ids.map((v, j) => (j === i ? e.target.value : v)),
                        )
                      }
                    >
                      {candidates
                        .filter((c) => c.id === r.id || !ids.includes(c.id))
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            FV-{c.number} · {c.title}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              ) : (
                <p>Analog tanlanmagan</p>
              )}
            </div>
          );
        })}
      </section>
      <div className="panel scroll">
        <table>
          <thead>
            <tr>
              <th>Xususiyat</th>
              <th>Obyekt</th>
              {[1, 2, 3].map((i) => (
                <th key={i}>Analog {i}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ["area", "Maydon (m²)"],
              ["rooms", "Xonalar"],
              ["floor", "Qavat"],
              ["condition", "Holat"],
              ["price_m2", "Narx / m²"],
              ["distance_m", "Masofa (m)"],
              ["similarity", "Moslik (%)"],
            ].map(([k, t]) => (
              <tr key={k}>
                <th>{t}</th>
                <td>{s[k] ?? "—"}</td>
                {[0, 1, 2].map((i) => (
                  <td key={i}>
                    {selected[i]
                      ? k === "price_m2"
                        ? fmt(selected[i].price_m2) + " " + selected[i].currency
                        : String(selected[i][k as keyof Analog] ?? "—")
                      : "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="actions">
        <Button
          disabled={busy || ids.length !== 3}
          className="primary"
          onClick={send}
        >
          <Send size={16} />
          Send to Fair Value
        </Button>
        {config.adapter === "simulation" && (
          <small>Sinov rejimi · tashqi tizimga yuborilmaydi</small>
        )}
      </div>
    </>
  );
}
