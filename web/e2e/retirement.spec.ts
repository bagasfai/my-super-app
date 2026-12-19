import { test, expect, seedAccount, expenseCategoryId } from "./fixtures";
import { duration, monthYear, planFire } from "../lib/fire";
import { num } from "../lib/format";
import { setLang } from "../lib/i18n/lang";

setLang("id");

const jakartaToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

function daysAgo(n: number) {
  const d = new Date(`${jakartaToday()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

test("plan early retirement from the investment balance and own numbers, and keep it after reload", async ({ page }) => {
  await seedAccount(page, { name: "Bibit", kind: "investment", opening_balance: 100_000_000 });
  await seedAccount(page, { name: "Kartu BCA", kind: "credit_card", opening_balance: -2_000_000, credit_limit: 10_000_000 });
  await page.goto("/savings");
  const main = page.locator("main:visible");
  await main.getByTestId("fire-link").click();
  await expect(page).toHaveURL(/\/retirement$/);

  await expect(main.getByText("Isi umur kamu dulu.")).toBeVisible();
  await main.getByLabel("Umur sekarang").fill("30");
  await main.getByLabel("Mau pensiun umur").fill("45");
  await main.getByLabel("Pengeluaran").fill("10000000");
  await main.getByLabel("Setoran investasi").fill("5000000");
  await expect(main.getByLabel("Pengeluaran")).toHaveValue("10.000.000");

  const plan = planFire({
    today: jakartaToday(), age: 30, targetAge: 45, returnPct: 8, inflationPct: 3.5,
    monthlySpend: 10_000_000, contribution: 5_000_000, invested: 100_000_000,
  });
  await expect(main.locator(".fire-say")).toHaveText(`Bisa berhenti kerja di umur ${plan.fireAge}.`);
  await expect(main.locator(".fire-sub")).toContainText(`${monthYear(plan.fireDate!)}, ${duration(plan.months!)} lagi.`);
  await expect(main).toContainText(`Angka FIRE Rp${num(3_000_000_000)}`);
  await expect(main).toContainText("Masih Rp2.000.000: Kartu BCA");
  await expect(main.locator(".ff-accounts")).toContainText("Bibit");

  await main.getByRole("button", { name: "Pensiun umur 45" }).click();
  await expect(main.locator(".fire-say")).toHaveText(`Setor Rp${num(plan.required)} sebulan buat pensiun umur 45.`);

  await expect(page.getByRole("status").getByText("Tersimpan")).toBeVisible();
  await page.reload();
  await expect(main.getByLabel("Umur sekarang")).toHaveValue("30");
  await expect(main.getByLabel("Setoran investasi")).toHaveValue("5.000.000");
  await expect(main.locator(".fire-say")).toHaveText(`Bisa berhenti kerja di umur ${plan.fireAge}.`);
});

test("averages spending from transactions, without tagged ones", async ({ page }) => {
  const acc = await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 20_000_000 });
  const category_id = await expenseCategoryId(page);
  const tag = await (await page.request.post("/api/v1/tags", { data: { name: "nikahan" } })).json();
  const post = (data: object) => page.request.post("/api/v1/finance/transactions", {
    headers: { "Idempotency-Key": crypto.randomUUID() }, data: { account_id: acc.id, ...data },
  });
  for (const r of [
    await post({ kind: "expense", amount: -3_000_000, category_id, txn_date: daysAgo(29) }),
    await post({ kind: "expense", amount: -9_000_000, category_id, txn_date: daysAgo(5), tag_ids: [tag.id] }),
  ]) expect(r.ok(), await r.text()).toBeTruthy();

  const before = await (await page.request.get("/api/v1/finance/fire")).json();
  expect(before.data.days).toBe(30);
  expect(before.data.avg_spend).toBe(Math.round(12_000_000 * 365.25 / 12 / 30));

  await page.goto("/retirement");
  const main = page.locator("main:visible");
  await expect(main).toContainText(`rata-rata 30 hari terakhir: Rp${num(before.data.avg_spend)}`);
  await main.getByRole("group", { name: "Jangan hitung tag" }).getByRole("button", { name: "#nikahan" }).click();
  await expect(main).toContainText(`rata-rata 30 hari terakhir: Rp${num(Math.round(3_000_000 * 365.25 / 12 / 30))}`);
});

test("refuses a retirement age that is not after the current age", async ({ page }) => {
  const res = await page.request.put("/api/v1/finance/fire", {
    data: { age: 40, target_age: 40, return_pct: 8, inflation_pct: 3.5, exclude_tags: [] },
  });
  expect(res.status()).toBe(422);
  expect((await res.json()).error.fields.target_age).toBeTruthy();
});
