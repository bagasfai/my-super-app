import { test, expect, seedAccount } from "./fixtures";

// Recording that began before this period, so allowances are not cut to the days left.
const longAgo = () => new Date(Date.now() - 70 * 86400000).toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

async function categoryId(page: import("@playwright/test").Page, name: string) {
  const { categories } = await (await page.request.get("/api/v1/finance/categories")).json();
  return categories.find((c: { name: string }) => c.name === name).id as string;
}

test("build a plan, see spending per line, and switch the period to another plan", async ({ page }) => {
  const acc = await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 2_000_000, opening_date: longAgo() });
  await page.goto("/budget");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await main.getByRole("button", { name: "Buat rencana" }).click();
  await expect(sheet.getByLabel("Nama rencana baru")).toHaveValue("Normal");
  await sheet.getByRole("button", { name: "Buat rencana" }).click();
  await expect(sheet).toHaveCount(0);

  const addLine = async (name: string, amount: string, category: string, routine = false) => {
    await main.getByRole("button", { name: "Tambah baris" }).click();
    await sheet.getByLabel("Nama").fill(name);
    await sheet.getByLabel("Jatah per periode (Rp)").fill(amount);
    await sheet.getByRole("group", { name: "Kategori" }).getByRole("button", { name: category, exact: true }).click();
    if (routine) await sheet.getByRole("switch", { name: /^Rutin/ }).click();
    await sheet.getByRole("button", { name: "Tambah baris" }).click();
    await expect(sheet).toHaveCount(0);
  };
  await addLine("Makan", "1800000", "Makan & Minum");
  await addLine("Bensin", "500000", "Transport", true);

  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
  for (const [cat, amount] of [["Makan & Minum", -35000], ["Transport", -50000], ["Hiburan & Sosial", -20000]] as const) {
    const res = await page.request.post("/api/v1/finance/transactions", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: { kind: "expense", amount, account_id: acc.id, category_id: await categoryId(page, cat), txn_date: today },
    });
    expect(res.ok()).toBeTruthy();
  }
  await page.reload();

  await expect(main).toContainText("2.215.000");
  await expect(main.getByRole("button", { name: /^Makan,/ })).toContainText("sisa 1.765.000");
  await expect(main.getByRole("button", { name: /^Bensin,/ })).toContainText("50.000 dari 500.000");
  await expect(main).toContainText("Ada 20.000 di luar anggaran");

  await page.getByRole("link", { name: "Transaksi" }).click();
  const { days_left } = await (await page.request.get("/api/v1/finance/safe-to-spend")).json();
  const daily = Math.floor(1_500_000 / days_left).toLocaleString("id-ID");
  await expect(page.locator("main:visible")).toContainText(daily);
  await page.getByRole("button", { name: "Rincian" }).click();
  await expect(page.locator("main:visible")).toContainText("Pengeluaran Rutin hari ini (50.000)");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole("link", { name: "Anggaran" }).click();
  await main.getByRole("button", { name: "Atur" }).click();
  await sheet.getByRole("button", { name: "Buat rencana baru" }).click();
  await sheet.getByLabel("Nama rencana baru").fill("Survival");
  await sheet.getByRole("button", { name: "Buat rencana" }).click();
  await expect(sheet).toHaveCount(0);
  await main.getByRole("button", { name: "Atur" }).click();
  await expect(sheet.getByRole("radio", { name: /Survival/ })).toHaveAttribute("aria-checked", "true");
  await expect(sheet.getByRole("radio", { name: /Survival/ })).toContainText("2 baris");
});

test("edit and delete a line", async ({ page }) => {
  await seedAccount(page, { name: "Tunai", kind: "cash", opening_balance: 100_000, opening_date: longAgo() });
  const plan = await (await page.request.post("/api/v1/finance/budget-plans", { data: { name: "Normal" } })).json();
  await page.request.post(`/api/v1/finance/budget-plans/${plan.id}/lines`, { data: { name: "Laundry", amount: 250000 } });
  await page.goto("/budget");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await main.getByRole("button", { name: /^Laundry,/ }).click();
  await sheet.getByLabel("Jatah per periode (Rp)").fill("300000");
  await sheet.getByRole("button", { name: "Simpan" }).click();
  await expect(main.getByRole("button", { name: /^Laundry,/ })).toContainText("sisa 300.000");

  await main.getByRole("button", { name: /^Laundry,/ }).click();
  await sheet.getByRole("button", { name: "Hapus baris" }).click();
  await sheet.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(main.getByText("masih kosong")).toBeVisible();
});

test("started recording mid-period: allowances cover the days left, and a paid Rutin line reserves nothing", async ({ page }) => {
  await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 2_000_000 });
  const plan = await (await page.request.post("/api/v1/finance/budget-plans", { data: { name: "Normal" } })).json();
  await page.request.post(`/api/v1/finance/budget-plans/${plan.id}/lines`, { data: { name: "Kos", amount: 1_400_000, reserve_remaining: true } });
  const b = await (await page.request.get("/api/v1/finance/budget")).json();
  const dayMs = 86400000;
  const total = (Date.parse(b.period.end) - Date.parse(b.period.start)) / dayMs + 1;
  const left = (Date.parse(b.period.end) - Date.parse(b.today)) / dayMs + 1;
  const allowance = Math.floor((1_400_000 * left) / total);
  expect(b.lines[0].allowance).toBe(allowance);
  expect(b.tracked_from).toBe(b.today === b.period.start ? null : b.today);

  await page.goto("/budget");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");
  const kos = main.getByRole("button", { name: /^Kos,/ });
  await expect(kos).toContainText(`sisa ${allowance.toLocaleString("id-ID")}`);
  if (b.tracked_from) await expect(main).toContainText(`dihitung untuk ${left} dari ${total} hari`);
  let s = (await (await page.request.get("/api/v1/finance/safe-to-spend")).json());
  expect(s.routine_reserve).toBe(allowance);

  await kos.click();
  await sheet.getByRole("switch", { name: /^Sudah dibayar periode ini/ }).click();
  await sheet.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Kos ditandai lunas")).toBeVisible();
  await expect(kos).toContainText("Lunas");
  s = (await (await page.request.get("/api/v1/finance/safe-to-spend")).json());
  expect(s.routine_reserve).toBe(0);
  expect(s.daily).toBe(Math.floor(2_000_000 / s.days_left));

  await kos.click();
  await sheet.getByRole("switch", { name: /^Sudah dibayar periode ini/ }).click();
  await sheet.getByRole("button", { name: "Simpan" }).click();
  await expect(kos).toContainText(`sisa ${allowance.toLocaleString("id-ID")}`);
});
