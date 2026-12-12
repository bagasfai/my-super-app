import { test, expect, seedAccount, saveSheet, typeAmount } from "./fixtures";

test("an expense recorded with no signal waits on the phone and is sent once back online", async ({ page, context }) => {
  await seedAccount(page, { name: "Tunai", kind: "cash", opening_balance: 100_000 });
  await page.goto("/");
  const main = page.locator("main:visible");
  await expect(page.getByRole("button", { name: "Catat transaksi" })).toBeVisible();

  await context.setOffline(true);
  await expect(main.getByRole("button", { name: /^Offline/ })).toBeVisible();

  await page.getByRole("button", { name: "Catat transaksi" }).click();
  await typeAmount(page, ["3", "5", "000"]);
  await page.getByLabel("Catatan").fill("Bakso");
  await saveSheet(page);
  await expect(page.getByRole("status").getByText("Pengeluaran Rp35.000 disimpan di HP, dikirim begitu ada sinyal")).toBeVisible();

  const row = main.getByRole("button", { name: /Bakso/ });
  await expect(row).toContainText("belum terkirim");
  await expect(row).toContainText("−35.000");
  const pill = main.getByRole("button", { name: /1 belum terkirim/ });
  await pill.click();
  const sheet = page.getByRole("dialog", { name: "Antrean kirim" });
  await expect(sheet).toContainText("Bakso");
  await expect(sheet.getByRole("button", { name: "Menunggu sinyal" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Tutup form" }).click();

  await context.setOffline(false);
  await expect(row).not.toContainText("belum terkirim");
  await expect(row).toContainText("−35.000");
  await expect(main.getByRole("button", { name: /terkirim|Offline|Mengirim/ })).toHaveCount(0);

  const { transactions } = await (await page.request.get("/api/v1/finance/transactions?limit=10")).json();
  expect(transactions.filter((t: { note: string }) => t.note === "Bakso")).toHaveLength(1);
});

test("a quick entry tapped with no signal is queued too", async ({ page, context }) => {
  const acc = await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 200_000 });
  const { categories } = await (await page.request.get("/api/v1/finance/categories")).json();
  const cat = categories.find((c: { kind: string; system_key: string | null }) => c.kind === "expense" && !c.system_key);
  const res = await page.request.post("/api/v1/finance/templates", {
    data: { name: "Kopi", kind: "expense", default_amount: 18_000, category_id: cat.id, account_id: acc.id, weekdays: 127 },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  await page.goto("/");
  const main = page.locator("main:visible");
  const tile = main.getByRole("button", { name: "Catat Kopi Rp18.000 dari GoPay" });
  await expect(tile).toBeVisible();

  await context.setOffline(true);
  await tile.click();
  await expect(page.getByRole("status").getByText("Kopi Rp18.000 disimpan di HP, dikirim begitu ada sinyal")).toBeVisible();
  await expect(main.getByRole("button", { name: /Kopi.*belum terkirim/ })).toBeVisible();

  await context.setOffline(false);
  await expect(main.getByRole("button", { name: /belum terkirim/ })).toHaveCount(0);
  const { transactions } = await (await page.request.get("/api/v1/finance/transactions?limit=10")).json();
  expect(transactions.filter((t: { amount: number }) => t.amount === -18_000)).toHaveLength(1);
});
