import { request as newRequest } from "@playwright/test";
import { test, expect, seedAccount, expenseCategoryId } from "./fixtures";

const jakartaToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

test("download the full backup and the transactions CSV", async ({ page }) => {
  const acc = await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 2_000_000 });
  const category = await expenseCategoryId(page);
  const res = await page.request.post("/api/v1/finance/transactions", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { kind: "expense", amount: -25_000, account_id: acc.id, category_id: category, txn_date: jakartaToday(), note: "Kopi, susu" },
  });
  expect(res.ok(), await res.text()).toBeTruthy();

  const csv = await page.request.get("/api/v1/finance/export/transactions.csv");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const text = (await csv.text()).replace(/^﻿/, "");
  const lines = text.trim().split("\n");
  expect(lines[0]).toContain("Tanggal,Akun,Jenis,Kategori,Jumlah,Catatan");
  expect(text).toContain(`${jakartaToday()},BCA,Pengeluaran,`);
  expect(text).toContain(`-25000,"Kopi, susu"`);
  expect(text).toContain("Saldo awal");

  const lastYear = await page.request.get("/api/v1/finance/export/transactions.csv?from=2000-01-01&to=2000-12-31");
  expect((await lastYear.text()).trim().split("\n")).toHaveLength(1);
  const bad = await page.request.get("/api/v1/finance/export/transactions.csv?from=kemarin");
  expect(bad.status()).toBe(422);

  const zip = await page.request.get("/api/v1/finance/export/backup.zip");
  expect(zip.status()).toBe(200);
  expect(zip.headers()["content-disposition"]).toMatch(/backup-keuangan-\d{4}-\d{2}-\d{2}\.zip/);
  const body = await zip.body();
  expect(body.subarray(0, 2).toString()).toBe("PK");
  for (const name of ["transaksi.csv", "data/transactions.csv", "data/bill_payments.csv", "BACA-SAYA.txt"]) {
    expect(body.includes(Buffer.from(name)), name).toBeTruthy();
  }

  await page.goto("/settings");
  const main = page.locator("main:visible");
  await expect(main.getByRole("link", { name: "Download backup" })).toHaveAttribute("href", "/api/v1/finance/export/backup.zip");
  await main.getByRole("button", { name: "Tahun ini" }).click();
  await expect(main.getByRole("link", { name: "Download CSV" })).toHaveAttribute("href", /from=\d{4}-01-01&to=\d{4}-12-31/);
});

test("subscribe to the bills calendar, replace the link, and turn it off", async ({ page, baseURL }) => {
  const acc = await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 5_000_000 });
  const bill = await page.request.post("/api/v1/finance/bills", {
    data: { name: "Kost", kind: "fixed", amount: 1_500_000, frequency: "monthly", due_day: 28, pay_from_account_id: acc.id },
  });
  expect(bill.ok(), await bill.text()).toBeTruthy();

  await page.goto("/settings");
  const main = page.locator("main:visible");
  await main.getByRole("button", { name: "Buat link kalender" }).click();
  const field = main.getByLabel("Link kalender");
  await expect(field).toHaveValue(/\/api\/v1\/cal\/[\w-]{32,}\.ics$/);
  const url = await field.inputValue();
  await expect(main.getByRole("link", { name: "Tambah ke Kalender iPhone" })).toHaveAttribute("href", /^webcal:\/\//);
  await expect(main.getByRole("link", { name: "Tambah ke Google Calendar" })).toHaveAttribute("href", /calendar\.google\.com.*cid=webcal/);
  await expect(main.getByText("Kost", { exact: true }).first()).toBeVisible();

  // A calendar app has no session cookie: the link alone must be enough.
  const outsider = await newRequest.newContext({ baseURL });
  const ics = await outsider.get(url);
  expect(ics.status()).toBe(200);
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  const body = await ics.text();
  expect(body).toContain("BEGIN:VCALENDAR\r\n");
  expect(body).toContain("SUMMARY:Kost Rp1.500.000\r\n");
  expect(body).toContain("Bayar dari BCA.");

  await page.reload();
  await expect(main.getByText(/Terakhir diambil kalender/)).toBeVisible();

  await main.getByRole("button", { name: "Ganti link" }).click();
  await main.getByRole("group", { name: "Konfirmasi" }).getByRole("button", { name: "Ganti link" }).click();
  await expect(field).not.toHaveValue(url);
  expect((await outsider.get(url)).status()).toBe(404);
  const fresh = await field.inputValue();
  expect((await outsider.get(fresh)).status()).toBe(200);

  await main.getByRole("button", { name: "Matikan link" }).click();
  await main.getByRole("group", { name: "Konfirmasi" }).getByRole("button", { name: "Matikan link" }).click();
  await expect(main.getByRole("button", { name: "Buat link kalender" })).toBeVisible();
  expect((await outsider.get(fresh)).status()).toBe(404);
  await outsider.dispose();
});
