import { test, expect, expenseCategoryId, seedAccount, saveSheet, typeAmount } from "./fixtures";

test("a card purchase split into 6 months counts 500rb a month in Laporan and Tagihan", async ({ page }) => {
  const card = await seedAccount(page, { name: "BCA Visa", kind: "credit_card", opening_balance: 0, credit_limit: 20_000_000 });
  await page.goto("/");
  const main = page.locator("main:visible");

  await page.getByRole("button", { name: "Catat transaksi" }).click();
  await typeAmount(page, ["3", "000", "000"]);
  await page.getByLabel("Catatan").fill("HP baru");
  const split = page.getByRole("group", { name: "Cicilan kartu" });
  await split.getByRole("button", { name: "6x" }).click();
  await expect(page.getByRole("dialog").getByText("Rp500.000 per bulan", { exact: false })).toBeVisible();
  await saveSheet(page);

  const row = main.getByRole("button", { name: /HP baru/ });
  await expect(row).toContainText("cicilan 6x");
  await expect(row).toContainText("−3.000.000");

  const card0 = await (await page.request.get(`/api/v1/finance/accounts`)).json();
  const bal = card0.accounts.find((a: { id: string }) => a.id === card.id).balance;
  expect(bal).toBe(-3_000_000);

  await page.goto("/laporan");
  await expect(main.locator(".top-list li").first()).toContainText("Cicilan 1 dari 6");
  await expect(main.locator(".top-list li").first()).toContainText("500.000");
  await expect(main.getByText("3.000.000")).toHaveCount(0);

  await page.goto("/tagihan");
  await expect(main.locator(".loan-card", { hasText: "HP baru" })).toBeVisible();

  await page.goto("/");
  await row.click();
  await expect(split.getByRole("button", { name: "6x" })).toHaveAttribute("aria-pressed", "true");
  await split.getByRole("button", { name: "Penuh" }).click();
  await saveSheet(page);
  await expect(row).not.toContainText("cicilan");

  await page.goto("/laporan");
  await expect(main.locator(".top-list li").first()).toContainText("3.000.000");
  await expect(main.locator(".top-list li").first()).not.toContainText("Cicilan");
});

test("the split choice only shows for a credit card", async ({ page }) => {
  await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 100_000 });
  await page.goto("/");
  await page.getByRole("button", { name: "Catat transaksi" }).click();
  await expect(page.getByRole("group", { name: "Cicilan kartu" })).toHaveCount(0);
});

test("the card statement asks for one month of a split purchase, interest included", async ({ page }) => {
  const card = await seedAccount(page, { name: "BCA Visa", kind: "credit_card", opening_balance: 0, credit_limit: 20_000_000 });
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
  const category_id = await expenseCategoryId(page);
  for (const [amount, installment_count, installment_monthly] of [[-3_000_000, 6, 545_000], [-100_000, 0, 0]] as const) {
    const res = await page.request.post("/api/v1/finance/transactions", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: { kind: "expense", amount, account_id: card.id, category_id, txn_date: today, installment_count, installment_monthly },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
  const bill = await page.request.post("/api/v1/finance/bills", {
    data: { name: "Kartu BCA", kind: "card_statement", due_day: 1, statement_day: 31, card_account_id: card.id },
  });
  expect(bill.ok(), await bill.text()).toBeTruthy();
  const { occurrences } = await (await page.request.get("/api/v1/finance/bills")).json();
  const amounts = occurrences.filter((o: { kind: string }) => o.kind === "card_statement").map((o: { amount: number }) => o.amount);
  expect(amounts).toContain(645_000);
  expect(amounts).not.toContain(3_100_000);

  const bad = await page.request.post("/api/v1/finance/transactions", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { kind: "expense", amount: -50_000, account_id: card.id, category_id, txn_date: today, installment_count: 40 },
  });
  expect(bad.status()).toBe(422);
});

test("interest and an admin fee land as their own lines, next to the purchase slice", async ({ page }) => {
  const card = await seedAccount(page, { name: "BCA Visa", kind: "credit_card", opening_balance: 0, credit_limit: 20_000_000 });
  await page.goto("/");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await page.getByRole("button", { name: "Catat transaksi" }).click();
  await typeAmount(page, ["3", "000", "000"]);
  await page.getByLabel("Catatan").fill("HP baru");
  await page.getByRole("group", { name: "Cicilan kartu" }).getByRole("button", { name: "6x" }).click();
  await sheet.getByLabel("Tagihan per bulan").fill("400000");
  await expect(sheet.getByText("minimal Rp500.000", { exact: false })).toBeVisible();
  await sheet.getByLabel("Tagihan per bulan").fill("545000");
  await sheet.getByLabel("Biaya admin").fill("50000");
  await expect(sheet.getByText("Pokok 500.000 + bunga 45.000, total bunga Rp270.000", { exact: false })).toBeVisible();
  await saveSheet(page);

  const bal = (await (await page.request.get("/api/v1/finance/accounts")).json()).accounts.find((a: { id: string }) => a.id === card.id).balance;
  expect(bal).toBe(-3_000_000);

  await page.goto("/laporan");
  await expect(main.getByText("595.000").first()).toBeVisible();
  await expect(main.locator(".cat-row", { hasText: "Keuangan" })).toContainText("95.000");
  await expect(main.locator(".top-list li", { hasText: "Bunga HP baru" })).toContainText("Bunga cicilan 1 dari 6");
  await expect(main.locator(".top-list li", { hasText: "Biaya admin HP baru" })).toContainText("50.000");

  await page.goto("/tagihan");
  await expect(main.locator(".loan-card", { hasText: "HP baru" })).toContainText("545.000 per bulan");

  await page.goto("/");
  await main.getByRole("button", { name: /HP baru/ }).click();
  await expect(sheet.getByLabel("Tagihan per bulan")).toHaveValue("545.000");
  await expect(sheet.getByLabel("Biaya admin")).toHaveValue("50.000");
});
