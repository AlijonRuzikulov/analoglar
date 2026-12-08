import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  LayoutDashboard,
  Building2,
  SquarePlus,
  MapPinned,
  Folders,
  ChartNoAxesCombined,
  Archive,
  Braces,
  UsersRound,
  Settings,
  PanelLeftClose,
  Menu,
  Search,
  ChevronRight,
  LogOut,
  Database,
  ChevronDown,
  PanelLeft,
  Layers3,
} from "lucide-react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./style.css";
import { api, Config, go, Locations, setToken, User } from "./model";
import { Brand, Button, State, useLoad } from "./components/ui";
import { Dashboard } from "./Dashboard";
import { Catalog, Detail } from "./Catalog";
import { Editor } from "./Editor";
import { Integration } from "./Integration";
import { Admin } from "./Admin";
import { navigation } from "./i18n";
const routes = [
  "home",
  "all",
  "add",
  "map",
  "mine",
  "analytics",
  "archive",
  "integration",
  "users",
  "settings",
];
const icons = [
  LayoutDashboard,
  Building2,
  SquarePlus,
  MapPinned,
  Folders,
  ChartNoAxesCombined,
  Archive,
  Braces,
  UsersRound,
  Settings,
];
function Login({ sb }: { sb: SupabaseClient }) {
  const [msg, note] = useState(""),
    [signup, toggle] = useState(false);
  return (
    <div className="login">
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            v = {
              email: String(f.get("email")),
              password: String(f.get("password")),
            };
          const res = signup
            ? await sb.auth.signUp(v)
            : await sb.auth.signInWithPassword(v);
          note(
            res.error?.message ||
              (signup ? "Elektron pochtangizni tekshiring" : "Kirilmoqda…"),
          );
        }}
      >
        <Brand />
        <h1>{signup ? "Ro‘yxatdan o‘tish" : "Tizimga kirish"}</h1>
        <label>
          Elektron pochta
          <input type="email" name="email" required />
        </label>
        <label>
          Parol
          <input type="password" name="password" minLength={8} required />
        </label>
        <Button className="primary">
          {signup ? "Hisob yaratish" : "Kirish"}
        </Button>
        <Button type="button" onClick={() => toggle(!signup)}>
          {signup ? "Kirish" : "Ro‘yxatdan o‘tish"}
        </Button>
        {msg && <p role="status">{msg}</p>}
      </form>
    </div>
  );
}
function App() {
  const {
    data: config,
    error,
    reload,
  } = useLoad(() => api<Config>("/config"), []);
  const [sb, setSb] = useState<SupabaseClient>(),
    [session, auth] = useState<string | null>();
  useEffect(() => {
    if (!config) return;
    if (config.demo) {
      auth("demo");
      return;
    }
    const client = createClient(config.url, config.anonKey);
    setSb(client);
    const { data } = client.auth.onAuthStateChange((_e, s) => {
      setToken(s?.access_token || "");
      auth(s?.user.id || null);
    });
    return () => data.subscription.unsubscribe();
  }, [config]);
  if (!config || session === undefined)
    return <State error={error} retry={reload} />;
  if (session === null && sb) return <Login sb={sb} />;
  return (
    <Workspace
      key={session}
      config={config}
      logout={
        sb
          ? async () => {
              await api("/logout", "POST");
              await sb.auth.signOut();
            }
          : undefined
      }
    />
  );
}
function Workspace({
  config,
  logout,
}: {
  config: Config;
  logout?: () => void;
}) {
  const { data, error, reload } = useLoad(
    async () => ({
      loc: await api<Locations>("/locations"),
      user: await api<User>("/me"),
    }),
    [],
  );
  const [hash, setHash] = useState(location.hash.slice(1) || "home"),
    [collapsed, collapse] = useState(false),
    [mobile, open] = useState(false),
    [search, q] = useState("");
  useEffect(() => {
    const fn = () => {
      setHash(location.hash.slice(1) || "home");
      open(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  if (!data) return <State error={error} retry={reload} />;
  const [route, id] = hash.split("/"),
    { loc, user } = data,
    title =
      navigation.uz[routes.indexOf(route)] ||
      (route === "detail" ? "Analog tafsilotlari" : "Tahrirlash");
  const nav = (idx: number) => {
    const I = icons[idx];
    return (
      <button
        key={idx}
        className={"navitem " + (route === routes[idx] ? "active" : "")}
        title={navigation.uz[idx]}
        onClick={() => go(routes[idx])}
      >
        <I size={18} />
        <span>{navigation.uz[idx]}</span>
      </button>
    );
  };
  return (
    <div
      className={
        "app " + (collapsed ? "collapsed " : "") + (mobile ? "mobileOpen" : "")
      }
    >
      {mobile && (
        <button
          aria-label="Menyuni yopish"
          className="scrim"
          onClick={() => open(false)}
        />
      )}
      <aside>
        <div className="brandrow">
          <Brand />
        </div>
        <div className="navscroll">
          <small className="navgroup">Ish maydoni</small>
          {[0, 1, 2, 3, 4, 5, 6].map(nav)}
          <div className="navline" />
          <small className="navgroup">Tizim</small>
          {(user.role === "admin" ? [7, 8, 9] : [7]).map(nav)}
        </div>
        <div className="sidefoot">
          <div className="envmark">
            <i />
            {config.demo ? "Demo muhiti" : "Tizim faol"}
          </div>
          <button
            className="navitem"
            onClick={() => {
              if (window.innerWidth < 900) open(false);
              else collapse(!collapsed);
            }}
          >
            {collapsed ? <PanelLeft size={17} /> : <PanelLeftClose size={17} />}
            <span>Panelni yig‘ish</span>
          </button>
        </div>
      </aside>
      <div className="main">
        <header>
          <button
            className="hamb"
            aria-label="Menyu"
            onClick={() => open(true)}
          >
            <Menu size={20} />
          </button>
          <div className="crumb">
            <Layers3 size={15} />
            <span>Ish maydoni</span>
            <ChevronRight size={13} />
            <b>{title}</b>
          </div>
          <div className="headRight">
            <form
              className="searchbox global"
              onSubmit={(e) => {
                e.preventDefault();
                go("all/" + encodeURIComponent(search));
              }}
            >
              <Search size={15} />
              <input
                aria-label="Bazadan izlash"
                placeholder="Analoglarni qidirish..."
                value={search}
                onChange={(e) => q(e.target.value)}
              />
            </form>
            <span className="avatar">
              {config.demo ? "DA" : user.email.slice(0, 2).toUpperCase()}
            </span>
            {logout && (
              <button aria-label="Chiqish" onClick={logout}>
                <LogOut size={16} />
              </button>
            )}
          </div>
        </header>
        <main key={hash}>
          {route === "home" || route === "analytics" ? (
            <Dashboard analytics={route === "analytics"} />
          ) : ["all", "mine", "archive", "map"].includes(route) ? (
            <Catalog
              mode={route}
              locations={loc}
              initial={id ? decodeURIComponent(id) : ""}
            />
          ) : route === "detail" ? (
            <Detail id={id} user={user} />
          ) : route === "add" || route === "edit" ? (
            <Editor
              loc={loc}
              config={config}
              id={route === "edit" ? id : undefined}
            />
          ) : route === "integration" ? (
            <Integration loc={loc} config={config} />
          ) : ["users", "settings"].includes(route) && user.role === "admin" ? (
            <Admin page={route} user={user} loc={loc} />
          ) : (
            <p>Sahifa topilmadi.</p>
          )}
        </main>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
