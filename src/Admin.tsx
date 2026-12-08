import { useState } from "react";
import { api, User, Locations } from "./model";
import { Button, Heading, State, useLoad } from "./components/ui";
export function Admin({
  page,
  user,
  loc,
}: {
  page: string;
  user: User;
  loc: Locations;
}) {
  const { data, error, reload } = useLoad(() => api("/admin"), []);
  const [message, note] = useState(""),
    [token, show] = useState("");
  async function act(url: string, method: string, body?: any) {
    try {
      const out = await api(url, method, body);
      if (out?.token) show(out.token);
      note("Saqlandi");
      reload();
    } catch (e: any) {
      note(e.message);
    }
  }
  if (!data) return <State error={error} retry={reload} />;
  return (
    <>
      <Heading
        title={page === "users" ? "Foydalanuvchilar" : "Sozlamalar"}
        sub={
          page === "users"
            ? "Foydalanuvchilar va kirish huquqlari"
            : "Moslik qoidalari va integratsiya ruxsatlari"
        }
      />
      {message && <p role="status">{message}</p>}
      {page === "users" ? (
        <section className="panel">
          <h2>Ro‘yxatdan o‘tganlar</h2>
          {data.users.map((u: User) => (
            <div className="activity" key={u.id}>
              {u.email}
              <select
                aria-label="Rol"
                value={u.role}
                disabled={u.id === user.id}
                onChange={(e) =>
                  act("/users/" + u.id, "PATCH", { role: e.target.value })
                }
              >
                <option value="admin">Administrator</option>
                <option value="moderator">Moderator</option>
                <option value="user">Foydalanuvchi</option>
              </select>
            </div>
          ))}
        </section>
      ) : (
        <>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              act(
                "/weights",
                "PUT",
                Object.fromEntries(
                  Array.from(new FormData(e.currentTarget)).map(([k, v]) => [
                    k,
                    +v,
                  ]),
                ),
              );
            }}
          >
            <h2>Moslik mezonlari vazni</h2>
            <div className="formgrid">
              {Object.entries(data.weights).map(([k, v]) => (
                <label key={k}>
                  {
                    (
                      {
                        distance: "Masofa",
                        rooms: "Xonalar",
                        area: "Maydon",
                        floor: "Qavat",
                        condition: "Holat",
                        freshness: "Yangilik",
                        neighborhood: "Mahalla",
                        material: "Material",
                      } as any
                    )[k]
                  }
                  <input
                    name={k}
                    type="number"
                    min="0"
                    max="100"
                    required
                    defaultValue={String(v)}
                  />
                </label>
              ))}
            </div>
            <Button>Saqlash</Button>
          </form>
          <section className="panel">
            <h2>API mijozlari</h2>
            {data.clients.map((c: any) => (
              <div className="activity" key={c.id}>
                {c.name}
                <Button
                  disabled={!c.active}
                  onClick={() => act("/clients/" + c.id, "DELETE")}
                >
                  {c.active ? "Ruxsatni bekor qilish" : "Bekor qilingan"}
                </Button>
              </div>
            ))}
            <form
              className="actions"
              onSubmit={(e) => {
                e.preventDefault();
                act("/clients", "POST", {
                  name: new FormData(e.currentTarget).get("name"),
                });
              }}
            >
              <input
                name="name"
                aria-label="Mijoz nomi"
                placeholder="Mijoz nomi"
                required
              />
              <Button>Kalit yaratish</Button>
            </form>
            {token && (
              <p className="notice">
                Kalit bir marta ko‘rsatiladi <code>{token}</code>
              </p>
            )}
          </section>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              act(
                "/locations",
                "POST",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <h2>Mahalla qo‘shish</h2>
            <div className="formgrid">
              <label>
                Tuman
                <select name="district_id">
                  {loc.districts.map((x) => (
                    <option key={x.id} value={x.id}>
                      {loc.regions.find((r) => r.id === x.region_id)?.name} ·{" "}
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Mahalla
                <input name="name" required />
              </label>
            </div>
            <Button>Qo‘shish</Button>
          </form>
          <section className="panel">
            <h2>Audit jurnali</h2>
            {data.logs.map((log: any) => (
              <div key={log.id} className="activity">
                {log.actor} · {log.action}
                <small>{new Date(log.at).toLocaleString("uz")}</small>
              </div>
            ))}
          </section>
        </>
      )}
    </>
  );
}
