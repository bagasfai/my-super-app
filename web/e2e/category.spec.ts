import { test, expect, seedAccount } from "./fixtures";

type Cat = { id: string; name: string; kind: string; icon: string | null; color: string | null; archived: boolean; children?: Cat[] };

const list = async (page: import("@playwright/test").Page) =>
  ((await (await page.request.get("/api/v1/finance/categories?include_archived=true")).json()) as { categories: Cat[] }).categories;

test("add an income category with its own icon and colour, then edit and delete it", async ({ page }) => {
  await page.goto("/settings");
  await page.locator("main:visible").getByTestId("category-link").click();
  await expect(page).toHaveURL(/\/category$/);
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await main.getByRole("radio", { name: /Pemasukan/ }).click();
  await expect(main.getByRole("button", { name: /^Gaji/ })).toBeVisible();
  await expect(main.getByRole("button", { name: /^Makan & Minum/ })).toHaveCount(0);

  await main.getByRole("button", { name: "Tambah kategori pemasukan" }).click();
  await sheet.getByLabel("Nama").fill("Freelance");
  await sheet.getByRole("radio", { name: "Ungu" }).click();
  await sheet.getByRole("radio", { name: "Freelance" }).click();
  await sheet.getByRole("button", { name: "Tambah kategori" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(main.getByRole("button", { name: /^Freelance/ })).toBeVisible();

  let made = (await list(page)).find((c) => c.name === "Freelance")!;
  expect(made).toMatchObject({ kind: "income", icon: "laptop", color: "ube" });

  await main.getByRole("button", { name: /^Freelance/ }).click();
  await sheet.getByLabel("Nama").fill("Proyek sampingan");
  await sheet.getByRole("radio", { name: "Kerja" }).click();
  await sheet.getByRole("button", { name: "Simpan" }).click();
  await expect(sheet).toHaveCount(0);
  made = (await list(page)).find((c) => c.id === made.id)!;
  expect(made).toMatchObject({ name: "Proyek sampingan", icon: "briefcase" });

  await main.getByRole("button", { name: /^Proyek sampingan/ }).click();
  await sheet.getByRole("button", { name: "Hapus kategori" }).click();
  await sheet.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByRole("status").getByText("Proyek sampingan dihapus")).toBeVisible();
  expect((await list(page)).some((c) => c.id === made.id)).toBeFalsy();
});

test("a used category is archived instead of deleted, and can be restored", async ({ page }) => {
  const acc = await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 500_000 });
  const res = await page.request.post("/api/v1/finance/categories", { data: { name: "Ngopi", kind: "expense", icon: "coffee", color: "gula" } });
  const ngopi = (await res.json()) as Cat;
  const t = await page.request.post("/api/v1/finance/transactions", {
    data: { account_id: acc.id, amount: -25_000, kind: "expense", txn_date: new Date().toISOString().slice(0, 10), category_id: ngopi.id },
  });
  expect(t.ok(), await t.text()).toBeTruthy();

  await page.goto("/category");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");
  await main.getByRole("button", { name: /^Ngopi/ }).click();
  await sheet.getByRole("button", { name: "Hapus kategori" }).click();
  await sheet.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByRole("status").getByText("Ngopi sudah dipakai transaksi, jadi diarsipkan")).toBeVisible();
  expect((await list(page)).find((c) => c.id === ngopi.id)?.archived).toBe(true);

  await main.getByRole("button", { name: "Lihat 1 kategori diarsipkan" }).click();
  await main.getByRole("button", { name: "Pulihkan" }).click();
  await expect(page.getByRole("status").getByText("Ngopi dipulihkan")).toBeVisible();
  expect((await list(page)).find((c) => c.id === ngopi.id)?.archived).toBe(false);
});

test("a sub-category joins its group and system categories cannot be deleted", async ({ page }) => {
  await page.goto("/category");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await main.getByRole("button", { name: "Tambah di Keuangan" }).click();
  await expect(sheet.getByLabel("Masuk ke grup")).toHaveValue(/.+/);
  await sheet.getByLabel("Nama").fill("Asuransi");
  await sheet.getByRole("radio", { name: "Asuransi" }).click();
  await sheet.getByRole("button", { name: "Tambah kategori" }).click();
  await expect(sheet).toHaveCount(0);
  const keu = (await list(page)).find((c) => c.name === "Keuangan")!;
  expect(keu.children?.some((c) => c.name === "Asuransi" && c.icon === "shield-check")).toBeTruthy();

  await main.getByRole("button", { name: /^Bunga/ }).click();
  await expect(sheet.getByText(/dipakai sistem/)).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Hapus kategori" })).toHaveCount(0);
});

test("pages show placeholders while data loads", async ({ page }) => {
  await page.route("**/api/v1/finance/categories?include_archived=true", async (r) => {
    await new Promise((f) => setTimeout(f, 1200));
    await r.continue();
  });
  await page.goto("/category");
  await expect(page.locator("main:visible").getByRole("status", { name: "Memuat" }).first()).toBeVisible();
  await expect(page.locator("main:visible").getByRole("button", { name: /^Gaji|^Makan & Minum/ }).first()).toBeVisible();
});
