import { useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Database,
  BadgeCheck,
  CalendarPlus,
  Coins,
  Plus,
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  ChartSpline,
  MapPinned,
  ChevronRight,
} from "lucide-react";
import {
  api,
  Analog,
  fmt,
  go,
  types,
  allRecords,
  monthNames,
  date,
} from "./model";
import { Button, PropertyCard, useLoad, State, Heading } from "./components/ui";
import { GeoMap } from "./components/Map";
const colors = ["#3166d9", "#77a3f2", "#a9bdeb", "#e5ebf5"];
export function Dashboard({ analytics = false }: { analytics?: boolean }) {
  const { data, error, reload } = useLoad(
    async () => ({ stats: await api("/dashboard"), rows: await allRecords() }),
    [],
  );
  const [months, setMonths] = useState(6);
  if (!data) return <State error={error} retry={reload} />;
  const s = data.stats,
    rows = data.rows,
    monthsData = s.months
      .slice(-months)
      .map((m: any) => ({
        ...m,
        label: monthNames[Number(m.month.slice(-2)) - 1].slice(0, 3),
      }));
  const today =
    date(new Date().toISOString()) +
    " · " +
    [
      "Yakshanba",
      "Dushanba",
      "Seshanba",
      "Chorshanba",
      "Payshanba",
      "Juma",
      "Shanba",
    ][new Date().getDay()];
  return (
    <>
      {analytics ? (
        <Heading
          title="Bozor tahlili"
          sub="Hududlar, narxlar va obyekt turlari bo‘yicha ko‘rsatkichlar"
        />
      ) : (
        <section className="hero">
          <div className="heroImage" />
          <div className="heroText">
            <div className="heroDate">
              <CalendarDays size={14} />
              {today}
            </div>
            <h1>Boshqaruv paneli</h1>
            <p>Ko‘chmas mulk analoglari bazasining umumiy ko‘rinishi.</p>
            <Button className="heroBtn" onClick={() => go("add")}>
              <Plus size={16} /> Yangi analog qo‘shish
            </Button>
          </div>
        </section>
      )}
      <div className="statGrid">
        {[
          [
            Database,
            "Jami analoglar",
            fmt(s.total),
            "bazadagi yozuvlar",
            "blue",
          ],
          [
            BadgeCheck,
            "Faol analoglar",
            fmt(s.active),
            "arxivdan tashqari",
            "green",
          ],
          [
            CalendarPlus,
            "Bugun qo‘shilgan",
            fmt(s.today),
            "yangi analoglar",
            "purple",
          ],
          [
            Coins,
            "O‘rtacha narx / m²",
            fmt(s.prices.find((v: any) => v.currency === "USD")?.average || 0),
            "USD hisobida",
            "orange",
          ],
        ].map(([I, t, n, l, c]: any) => (
          <div className="stat" key={t}>
            <div className="statLabel">
              <span className={"iconBox " + c}>
                <I size={17} />
              </span>
              {t}
            </div>
            <div className="statValue">
              {t === "O‘rtacha narx / m²" ? "$" : ""}
              {n}
            </div>
            <small>{l}</small>
          </div>
        ))}
      </div>
      <div className="charts">
        <section className="panel trend">
          <div className="sectionHead">
            <div>
              <h2>Baza dinamikasi</h2>
              <p>Oylar bo‘yicha qo‘shilgan analoglar</p>
            </div>
            <select
              aria-label="Davr"
              value={months}
              onChange={(e) => setMonths(+e.target.value)}
            >
              <option value={6}>6 oy</option>
              <option value={3}>3 oy</option>
            </select>
          </div>
          <ResponsiveContainer width="100%" height={174}>
            <AreaChart
              data={monthsData}
              margin={{ top: 12, right: 8, left: -28, bottom: 0 }}
            >
              <defs>
                <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#5189fa" stopOpacity=".24" />
                  <stop offset="100%" stopColor="#5189fa" stopOpacity=".015" />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="#e5eaf1"
                strokeDasharray="3 4"
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "#718095" }}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "#718095" }}
              />
              <Tooltip />
              <Area
                name="Analoglar"
                type="monotone"
                dataKey="count"
                stroke="#3268dc"
                fill="url(#area)"
                strokeWidth={3}
                isAnimationActive={false}
                dot={{ fill: "white", strokeWidth: 2, r: 3 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </section>
        <section className="panel">
          <div className="sectionHead">
            <div>
              <h2>Obyekt turlari</h2>
              <p>Faol analoglar taqsimoti</p>
            </div>
          </div>
          <div className="donutRow">
            <div className="donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={s.types}
                    dataKey="count"
                    innerRadius="69%"
                    outerRadius="95%"
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={3}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {s.types.map((v: any, i: number) => (
                      <Cell fill={colors[i]} key={v.name} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div>
                <b>{s.active}</b>
                <small>analog</small>
              </div>
            </div>
            <div className="legend">
              {s.types.map((v: any, i: number) => (
                <div key={v.name}>
                  <i style={{ background: colors[i] }} />
                  {types[v.name]}
                  <b>{v.count}</b>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
      {!analytics && (
        <section>
          <div className="sectionHead exterior">
            <div>
              <h2>So‘nggi analoglar</h2>
              <p>Bazaga oxirgi kiritilgan obyektlar</p>
            </div>
            <Button onClick={() => go("all")}>
              Barchasi <ArrowRight size={14} />
            </Button>
          </div>
          <div className="cards">
            {rows.slice(0, 3).map((r: Analog) => (
              <PropertyCard key={r.id} r={r} compact />
            ))}
          </div>
        </section>
      )}
      <div className="charts lower">
        <section className="panel">
          <h2>
            <MapPinned size={18} /> Geografik taqsimot
          </h2>
          <GeoMap rows={rows} />
        </section>
        <section className="panel">
          <h2>Hududlar bo‘yicha</h2>
          {s.regions.map((v: any) => (
            <p key={v.name}>
              {v.name} · {v.count}
            </p>
          ))}
          {s.districts.map((v: any) => (
            <div className="barrow" key={v.name}>
              <span>{v.name}</span>
              <b>{v.count}</b>
              <i
                style={{ width: (100 * v.count) / s.districts[0].count + "%" }}
              />
            </div>
          ))}
        </section>
      </div>
      <section className="panel">
        <h2>So‘nggi faoliyat</h2>
        {s.activity.map((a: any) => (
          <button
            className="activity"
            key={a.id}
            onClick={() => go("detail/" + a.analog_id)}
          >
            <span>
              {a.title} · {a.action}
            </span>
            <small>
              {a.actor} · {new Date(a.at).toLocaleDateString("uz")}
            </small>
            <ChevronRight size={14} />
          </button>
        ))}
      </section>
      {analytics && (
        <section className="panel">
          <h2>O‘rtacha narx / m²</h2>
          {s.prices.map((v: any) => (
            <p key={v.currency}>
              {fmt(v.average)} {v.currency}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
