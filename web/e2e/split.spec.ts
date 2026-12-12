import { test, expect, seedAccount, saveSheet, typeAmount } from "./fixtures";

test("split one receipt across two categories, then edit the parts", async ({ page }) => {
  await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 1_000_000 });
  await page.goto("/");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");
  const parts = sheet.getByRole("group", { name: "Pecah per kategori" });

  await page.getByRole("button", { name: "Catat transaksi" }).click();
  await typeAmount(page, ["3", "5", "0", "000"]);
  await page.getByLabel("Catatan").fill("Supermarket");
  await sheet.getByRole("button", { name: "Pecah" }).click();
  await parts.locator(".part-cat").nth(0).click();
  await sheet.getByRole("button", { name: "Belanja", exact: true }).click();
  await parts.getByLabel("Nominal bagian 1").fill("250000");
  await parts.locator(".part-cat").nth(1).click();
  await sheet.getByRole("button", { name: "Transport", exact: true }).click();
  await expect(parts.getByLabel("Sisa untuk bagian 2")).toHaveText("100.000");
  await saveSheet(page);

  const row = main.getByRole("button", { name: /Supermarket/ });
  await expect(row).toContainText("2 kategori");
  await expect(row).toContainText("−350.000");

  await page.goto("/laporan");
  await expect(main.locator(".cat-row", { hasText: "Belanja" })).toContainText("250.000");
  await expect(main.locator(".cat-row", { hasText: "Transport" })).toContainText("100.000");

  await page.goto("/");
  await row.click();
  await expect(parts.getByLabel("Nominal bagian 1")).toHaveValue("250.000");
  await parts.getByLabel("Nominal bagian 1").fill("200000");
  await expect(parts.getByLabel("Sisa untuk bagian 2")).toHaveText("150.000");
  await saveSheet(page);

  await page.goto("/laporan");
  await expect(main.locator(".cat-row", { hasText: "Transport" })).toContainText("150.000");

  await page.goto("/");
  await row.click();
  await sheet.getByRole("button", { name: "Batal pecah" }).click();
  await saveSheet(page);
  await expect(row).not.toContainText("kategori");
});

test("parts that overshoot the total can't be saved", async ({ page }) => {
  await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 1_000_000 });
  await page.goto("/");
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: "Catat transaksi" }).click();
  await typeAmount(page, ["1", "0", "0", "000"]);
  await sheet.getByRole("button", { name: "Pecah" }).click();
  const parts = sheet.getByRole("group", { name: "Pecah per kategori" });
  await parts.getByLabel("Nominal bagian 1").fill("150000");
  await expect(parts.getByLabel("Sisa untuk bagian 2")).toHaveText("lebih 50.000");
  await sheet.getByRole("button", { name: "Simpan" }).click();
  await expect(sheet.getByRole("alert")).toBeVisible();
  await expect(sheet).toBeVisible();
});

test("the API refuses parts that don't add up", async ({ page }) => {
  const acc = await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 1_000_000 });
  const { categories } = await (await page.request.get("/api/v1/finance/categories")).json();
  const ids = categories.filter((c: { kind: string; system_key: string | null }) => c.kind === "expense" && !c.system_key).map((c: { id: string }) => c.id);
  const res = await page.request.post("/api/v1/finance/transactions", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { kind: "expense", amount: -100_000, account_id: acc.id, splits: [{ category_id: ids[0], amount: -60_000 }, { category_id: ids[1], amount: -30_000 }] },
  });
  expect(res.status()).toBe(422);
  expect(await res.text()).toContain("selisih");
});
