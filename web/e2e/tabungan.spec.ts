import { test, expect, seedAccount, typeAmount, saveSheet } from "./fixtures";

test("create a goal and set money aside from another account", async ({ page }) => {
  await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 5_000_000 });
  await seedAccount(page, { name: "Jago Tabungan", kind: "savings", opening_balance: 2_000_000 });
  await page.goto("/tabungan");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await main.getByRole("button", { name: "Buat tabungan" }).click();
  await sheet.getByLabel("Untuk apa").fill("Dana darurat");
  await sheet.getByLabel("Target (Rp)").fill("10000000");
  await sheet.getByLabel("Disimpan di").selectOption({ label: "Jago Tabungan (saldo 2.000.000)" });
  await sheet.getByLabel("Sudah terkumpul (Rp)").fill("2000000");
  await sheet.getByLabel("Disisihkan tiap gajian (Rp)").fill("1000000");
  await sheet.getByRole("button", { name: "Buat tabungan" }).click();
  await expect(sheet).toHaveCount(0);
  const goal = main.getByRole("button", { name: /^Dana darurat/ });
  await expect(goal).toContainText("Periode ini kurang Rp1.000.000");

  await goal.click();
  await expect(sheet.getByLabel("Nominal (Rp)")).toHaveValue("1.000.000");
  await sheet.getByRole("button", { name: "Sisihkan Rp1.000.000" }).click();
  await expect(page.getByRole("status").getByText("Rp1.000.000 disisihkan ke Dana darurat")).toBeVisible();
  await expect(goal).toContainText("Periode ini sudah disisihkan");
  await expect(goal).toContainText("3.000.000");

  const { accounts } = await (await page.request.get("/api/v1/finance/accounts")).json();
  const bca = accounts.find((a: { name: string }) => a.name === "BCA");
  expect(bca.balance).toBe(4_000_000);
});

test("spending filed under an event leaves today's number alone", async ({ page }) => {
  await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 3_000_000 });
  const res = await page.request.post("/api/v1/finance/events", {
    data: { name: "Trip Bandung", start_date: "2020-01-01", end_date: "2099-12-31", lines: [{ name: "Semua", amount: 1_000_000 }] },
  });
  expect(res.ok(), await res.text()).toBeTruthy();

  await page.goto("/");
  const main = page.locator("main:visible");
  await main.getByRole("button", { name: "Catat transaksi" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: "Trip Bandung" })).toHaveAttribute("aria-pressed", "true");
  await typeAmount(page, ["1", "5", "0", "000"]);
  await saveSheet(page);
  await expect(main.getByText("Trip Bandung").first()).toBeVisible();
  await expect(main.getByText(/Sudah keluar Rp0 dari jatah/)).toBeVisible();

  await page.goto("/tabungan");
  await expect(main.getByRole("button", { name: /Trip Bandung/ })).toContainText("150.000");
});
