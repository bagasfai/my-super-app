import { test, expect, expenseCategoryId, seedAccount, saveSheet, typeAmount } from "./fixtures";

test("record an expense with the keypad, then edit and delete it", async ({ page }) => {
  await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 200_000 });
  await page.goto("/");
  const main = page.locator("main:visible");

  await page.getByRole("button", { name: "Catat transaksi" }).click();
  await typeAmount(page, ["3", "5", "000"]);
  await page.getByLabel("Catatan").fill("Makan siang");
  await saveSheet(page);

  const row = main.getByRole("button", { name: /Makan siang/ });
  await expect(row).toContainText("−35.000");

  await row.click();
  await page.getByRole("dialog").getByRole("button", { name: "Hapus semua" }).click();
  await typeAmount(page, ["4", "0", "000"]);
  await saveSheet(page);
  await expect(row).toContainText("−40.000");

  await row.click();
  await page.getByRole("button", { name: "Hapus transaksi" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row).toHaveCount(0);
});

test("a back-dated expense lands under its own day and updates the wallet", async ({ page }) => {
  const now = new Date();
  test.skip(now.getDate() === 1, "yesterday is in last month's calendar page");
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const label = yesterday.toLocaleDateString("id-ID", { day: "numeric", month: "long" });

  await seedAccount(page, { name: "Tunai", kind: "cash", opening_balance: 100_000 });
  await page.goto("/");

  await page.getByRole("button", { name: "Catat transaksi" }).click();
  await typeAmount(page, ["2", "2", "000"]);
  await page.getByRole("button", { name: /^Tanggal/ }).click();
  await page.getByRole("button", { name: label, exact: true }).click();
  await saveSheet(page);

  await expect(page.locator("main:visible").getByRole("heading", { name: /^Kemarin/ })).toBeVisible();

  await page.getByRole("link", { name: "Wallet" }).click();
  await expect(page.locator("main:visible").getByRole("button", { name: /^Tunai/ })).toContainText("78.000");
});

test("the ledger loads older transactions on scroll", async ({ page }) => {
  const acc = await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 1_000_000 });
  const category = await expenseCategoryId(page);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
  for (let i = 0; i < 60; i++) {
    const res = await page.request.post("/api/v1/finance/transactions", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: { kind: "expense", amount: -1000, account_id: acc.id, category_id: category, txn_date: today, note: `Parkir ${i}` },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
  await page.goto("/");
  const rows = page.locator("main:visible .row");
  await expect(rows).toHaveCount(50);
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows).toHaveCount(61);
});
