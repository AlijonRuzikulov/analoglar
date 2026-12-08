import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const url = process.env.TEST_BASE_URL;
if (!url)
  throw Error(
    "Set TEST_BASE_URL to an isolated local demo server. This check creates a record.",
  );
const base = new URL(url);
if (
  !["localhost", "127.0.0.1"].includes(base.hostname) ||
  (await (await fetch(url + "/api/v1/config")).json()).demo !== true
)
  throw Error("Local demo instance required");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
      viewport: { width: 1366, height: 900 },
    }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.getByRole("heading", { name: "Boshqaruv paneli" }).waitFor();
  await page.getByRole("button", { name: "Yangi analog qo‘shish" }).click();
  const fields = {
    "Obyekt nomi": "Brauzer sinovi",
    Mahalla: "Sinov MFY",
    "Ko‘cha": "Bog‘ ko‘chasi",
    "Uy raqami": "10",
    Kenglik: "41.225",
    Uzunlik: "69.22",
    "Umumiy maydon": "75",
    "Umumiy narx": "71000",
  };
  for (const [label, value] of Object.entries(fields))
    await page.getByLabel(label, { exact: false }).first().fill(value);
  await page
    .locator("input[type=file]")
    .setInputFiles("public/demo/gal-2.jpeg");
  await page.getByRole("button", { name: "Muqova", exact: true }).waitFor();
  await page.getByRole("button", { name: "Analogni saqlash" }).click();
  await page.getByRole("heading", { name: "Brauzer sinovi" }).waitFor();
  await page.locator(".cover").click();
  await page.getByRole("dialog").waitFor();
  await page.getByRole("button", { name: "Yopish", exact: true }).click();
  await page.getByRole("button", { name: "Arxivlash", exact: true }).click();
  await page.getByRole("button", { name: "Tiklash" }).waitFor();
  await page
    .getByRole("button", { name: "API integratsiyasi", exact: true })
    .click();
  await page.getByRole("button", { name: "Analoglarni topish" }).click();
  await page.locator(".previewPhoto").first().waitFor();
  assert.equal(await page.locator(".previewPhoto").count(), 3);
  await page.getByRole("button", { name: "Send to Fair Value" }).click();
  await page.getByText("Sinov eksporti saqlandi", { exact: false }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + "/#all");
  await page.locator(".property").first().waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "No horizontal overflow",
  );
  await page.getByRole("button", { name: "Menyu", exact: true }).click();
  await page
    .getByRole("button", { name: "Interaktiv xarita", exact: true })
    .click();
  await page.locator(".leaflet-container").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: desktop creation, upload, gallery, archive, three-record export and mobile navigation",
  );
} finally {
  await browser.close();
}
