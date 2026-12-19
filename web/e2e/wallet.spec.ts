import { test, expect, seedAccount, saveSheet, typeAmount } from "./fixtures";

test("add accounts and see net worth", async ({ page }) => {
  await page.goto("/wallet");
  const add = async (name: string, kind: string, balance: string, limit?: string) => {
    await page.getByRole("button", { name: /^Tambah/ }).first().click();
    await page.getByLabel("Nama akun").fill(name);
    await page.getByRole("button", { name: kind, exact: true }).click();
    await page.getByLabel(/saat ini/).fill(balance);
    if (limit) await page.getByLabel("Limit (Rp)").fill(limit);
    await page.getByRole("dialog").getByRole("button", { name: "Tambah akun" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await add("Tunai", "Tunai", "300000");
  await add("BCA", "Bank", "2150000");
  await add("Kartu Mandiri", "Kartu kredit", "245000", "4000000");

  const main = page.locator("main:visible");
  await expect(main.getByText("Total uang di 2 akun")).toBeVisible();
  await expect(main).toContainText("2.450.000");
  await expect(main).toContainText("kekayaan bersih 2.205.000");
  await expect(main).toContainText("Sisa limit 3.755.000");
});

test("transfer with an admin fee moves money and charges the fee", async ({ page }) => {
  await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 1_000_000 });
  await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 0 });
  await page.goto("/wallet");

  await page.getByRole("button", { name: "Transfer" }).click();
  await page.getByRole("group", { name: "Dari" }).getByRole("button", { name: "BCA" }).click();
  await page.getByRole("group", { name: "Ke" }).getByRole("button", { name: "GoPay" }).click();
  await typeAmount(page, ["5", "0", "000"]);
  await page.getByLabel(/Biaya admin/).fill("2500");
  await saveSheet(page);

  const main = page.locator("main:visible");
  await expect(main.getByRole("button", { name: /^BCA/ })).toContainText("947.500");
  await expect(main.getByRole("button", { name: /^GoPay/ })).toContainText("50.000");
});

test("adjusting a balance records the difference", async ({ page }) => {
  await seedAccount(page, { name: "Tunai", kind: "cash", opening_balance: 100_000 });
  await page.goto("/wallet");

  await page.getByRole("button", { name: "Sesuaikan saldo" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Tunai/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Hapus semua" }).click();
  await typeAmount(page, ["8", "2", "000"]);
  await saveSheet(page);

  await expect(page.locator("main:visible").getByRole("button", { name: /^Tunai/ })).toContainText("82.000");
});

test("a balance adjusted today counts toward today's safe-to-spend", async ({ page }) => {
  const acc = await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 0 });
  const res = await page.request.post(`/api/v1/finance/accounts/${acc.id}/balance`, { data: { balance: 900_000 } });
  expect(res.ok(), await res.text()).toBeTruthy();

  const home = await page.request.get("/api/v1/finance/home");
  const { safe_to_spend: s } = (await home.json()) as { safe_to_spend: { start_of_day_balance: number; daily: number } };
  expect(s.start_of_day_balance).toBe(900_000);
  expect(s.daily).toBeGreaterThan(0);
});
