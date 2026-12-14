import { test, expect, expenseCategoryId, seedAccount } from "./fixtures";

test("search, exclude a tag, and save the filter", async ({ page }) => {
  const acc = await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 500_000 });
  const category = await expenseCategoryId(page);
  const tag = await (await page.request.post("/api/v1/tags", { data: { name: "date" } })).json();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
  const add = async (note: string, amount: number, tags: string[] = []) => {
    const res = await page.request.post("/api/v1/finance/transactions", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: { kind: "expense", amount: -amount, account_id: acc.id, category_id: category, txn_date: today, note, tag_ids: tags },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  };
  await add("Kopi susu", 18_000);
  await add("Kopi berdua", 52_000, [tag.id]);
  await add("Bensin", 30_000);

  await page.goto("/");
  const main = page.locator("main:visible");
  await expect(main.getByRole("button", { name: /Bensin/ })).toBeVisible();

  await main.getByRole("searchbox", { name: "Cari transaksi" }).fill("kopi");
  await expect(main.getByRole("button", { name: /Bensin/ })).toHaveCount(0);
  await expect(main.getByText(/2 transaksi\. Keluar Rp70\.000/)).toBeVisible();

  // Search by amount finds the row whose price matches.
  await main.getByRole("searchbox", { name: "Cari transaksi" }).fill("30.000");
  await expect(main.getByRole("button", { name: /Bensin/ })).toBeVisible();
  await expect(main.getByRole("button", { name: /Kopi/ })).toHaveCount(0);
  await main.getByRole("button", { name: "Hapus pencarian" }).click();

  await main.getByRole("button", { name: /^Filter/ }).click();
  const sheet = page.getByRole("dialog");
  const chip = sheet.getByRole("button", { name: /^#date/ });
  await chip.click();
  await chip.click(); // second tap: without this tag
  await expect(chip).toHaveAttribute("data-state", "without");
  await sheet.getByPlaceholder("Misalnya: Tanpa date").fill("Tanpa date");
  await sheet.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(sheet).toHaveCount(0);

  await expect(main.getByRole("button", { name: /Kopi berdua/ })).toHaveCount(0);
  await expect(main.getByRole("button", { name: /Kopi susu/ })).toBeVisible();
  await expect(main.getByText(/3 transaksi\. Keluar Rp48\.000, masuk Rp0\./)).toBeVisible();
  await expect(main.getByRole("button", { name: "Tanpa date", pressed: true })).toBeVisible();

  await main.getByRole("button", { name: "Semua", exact: true }).click();
  await expect(main.getByRole("button", { name: /Kopi berdua/ })).toBeVisible();
});
