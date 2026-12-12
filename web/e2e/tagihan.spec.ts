import { test, expect, seedAccount } from "./fixtures";

const jakartaToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

test("add a bill due today, pay it, and undo the payment", async ({ page }) => {
  await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 5_000_000 });
  const day = String(Number(jakartaToday().slice(8, 10)));
  await page.goto("/tagihan");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await main.getByRole("button", { name: "Tambah tagihan" }).click();
  await sheet.getByLabel("Nama").fill("Kost");
  await sheet.getByLabel("Nominal (Rp)").fill("1500000");
  await sheet.getByLabel("Jatuh tempo tanggal").fill(day);
  await sheet.getByRole("button", { name: "Tambah tagihan" }).click();
  await expect(sheet).toHaveCount(0);

  await expect(main.getByText("1.500.000").first()).toBeVisible();
  await expect(main.getByText("1 tagihan belum dibayar", { exact: false })).toBeVisible();
  await expect(main.getByRole("button", { name: /Kost.*Hari ini/ })).toBeVisible();

  await page.goto("/");
  await page.locator("main:visible").getByRole("button", { name: /Rincian/ }).click();
  await expect(page.locator("main:visible").getByText("−1.500.000")).toBeVisible();

  await page.goto("/tagihan");
  await main.getByRole("button", { name: /Kost.*Hari ini/ }).click();
  await expect(sheet.getByLabel("Dari akun")).toHaveValue(/.+/);
  await sheet.getByRole("button", { name: "Bayar Rp1.500.000" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(main.getByText("Semua tagihan sebelum gajian sudah beres.")).toBeVisible();
  await expect(main.getByRole("button", { name: /Kost.*Lunas/ })).toBeVisible();

  const { transactions } = await (await page.request.get("/api/v1/finance/transactions?limit=5")).json();
  expect(transactions.some((t: { note: string; amount: number }) => t.note === "Bayar Kost" && t.amount === -1_500_000)).toBeTruthy();

  await main.getByRole("button", { name: /Kost.*Lunas/ }).click();
  await sheet.getByRole("button", { name: "Batalkan pembayaran" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(main.getByRole("button", { name: /Kost.*Hari ini/ })).toBeVisible();
});

test("add a loan instalment and see its progress", async ({ page }) => {
  await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 5_000_000 });
  await seedAccount(page, { name: "ShopeePinjam", kind: "loan", opening_balance: -2_000_000 });
  await page.goto("/tagihan");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await main.getByRole("button", { name: "Tambah tagihan" }).click();
  await sheet.getByRole("radio", { name: "Cicilan" }).click();
  await sheet.getByLabel("Akun utangnya").selectOption({ label: "ShopeePinjam" });
  await sheet.getByLabel("Nama").fill("ShopeePinjam");
  await sheet.getByLabel("Pokok pinjaman (Rp)").fill("3000000");
  await sheet.getByLabel("Jumlah cicilan").fill("6");
  await sheet.getByLabel("Sudah dibayar").fill("2");
  await sheet.getByLabel("Cicilan per bulan (Rp)").fill("550000");
  await expect(sheet.getByText("pokok 500.000, bunga 50.000", { exact: false })).toBeVisible();
  await sheet.getByRole("button", { name: "Tambah tagihan" }).click();
  await expect(sheet).toHaveCount(0);

  await expect(main.getByRole("img", { name: "2 dari 6 cicilan lunas" })).toBeVisible();
  await expect(main.getByText("sisa pokok 2.000.000").first()).toBeVisible();
  await expect(main.getByRole("button", { name: /ShopeePinjam.*Cicilan 3 dari 6/ })).toBeVisible();
});
