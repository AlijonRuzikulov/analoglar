import { fail } from "./schema.js";
export async function deliver(
  snapshot,
  live,
  config = process.env,
  request = fetch,
) {
  if (!live || !config.FAIR_VALUE_URL) return "simulation";
  if (
    !config.FAIR_VALUE_TOKEN ||
    new URL(config.FAIR_VALUE_URL).protocol !== "https:"
  )
    fail(503, "Adapter sozlamalari to‘liq emas");
  try {
    const result = await request(config.FAIR_VALUE_URL, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + config.FAIR_VALUE_TOKEN,
        "Content-Type": "application/json",
        "Idempotency-Key": snapshot.id,
      },
      body: JSON.stringify(snapshot),
      signal: AbortSignal.timeout(15000),
    });
    if (result.ok) return "delivered";
  } catch {
    /* A caller can retry with the same stored snapshot identifier. */
  }
  fail(502, "Fair Value eksportni tasdiqlamadi");
}
