import express from "express";
import path from "node:path";
import { connect, migrate, live } from "./db.js";
import { seed } from "./seed.js";
import { createApp } from "./app.js";
export async function start(dev = false) {
  const db = await connect();
  await migrate(db);
  if (!live) await seed(db);
  const app = createApp(db);
  let vite;
  if (dev) {
    const { createServer } = await import("vite");
    vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve("dist")));
    app.get("/{*path}", (req, res) =>
      res.sendFile(path.resolve("dist/index.html")),
    );
  }
  const port = Number(process.env.PORT) || 3000;
  const http = app.listen(port, live ? "0.0.0.0" : "127.0.0.1", () =>
    console.log(
      "Fair Value ready on port " +
        port +
        (live ? "" : " (local demonstration)"),
    ),
  );
  const stop = () =>
    http.close(async () => {
      await vite?.close();
      await db.close();
      process.exit(0);
    });
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
if (import.meta.url === new URL(process.argv[1], "file:").href) await start();
