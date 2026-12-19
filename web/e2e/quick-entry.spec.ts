import { test, expect, seedAccount } from "./fixtures";

type Cat = { id: string; name: string; kind: string; children?: Cat[] };

test("add a quick entry, record it with one tap, then undo", async ({ page }) => {
  await seedAccount(page, { name: "BCA", kind: "bank", opening_balance: 1_000_000 });
  await page.goto("/settings");
  const main = page.locator("main:visible");
  const sheet = page.getByRole("dialog");

  await main.getByRole("button", { name: "Tambah" }).first().click();
  await sheet.getByLabel("Nama").fill("Kopi");
  await sheet.getByLabel("Nominal (Rp)").fill("18000");
  await sheet.getByLabel("Kategori").selectOption({ index: 1 });
  await sheet.getByLabel("Akun").selectOption({ label: "BCA" });
  await sheet.getByRole("button", { name: "Tambah catat cepat" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(main.getByRole("button", { name: /Kopi.*18\.000/ })).toBeVisible();

  await page.goto("/");
  const tile = main.getByRole("button", { name: "Catat Kopi Rp18.000 dari BCA" });
  await tile.click();
  await expect(page.getByRole("status").getByText("Kopi Rp18.000 dicatat")).toBeVisible();
  await expect(tile).toHaveCount(0);
  await expect(main.getByRole("button", { name: /Kopi/ }).first()).toBeVisible();

  await page.getByRole("status").getByRole("button", { name: "Batal" }).click();
  await expect(page.getByRole("status").getByText("Kopi dibatalkan")).toBeVisible();
  await expect(tile).toBeVisible();
  const { transactions } = await (await page.request.get("/api/v1/finance/transactions?limit=5")).json();
  expect(transactions.some((t: { amount: number }) => t.amount === -18_000)).toBeFalsy();
});

test("a rule fills the category from the note", async ({ page }) => {
  await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 200_000 });
  const { categories } = (await (await page.request.get("/api/v1/finance/categories")).json()) as { categories: Cat[] };
  const transport = categories.find((c) => c.name === "Transport")!;
  const res = await page.request.post("/api/v1/finance/rules", {
    data: { name: "Grab", match: { note_contains: "grab" }, fill: { category_id: transport.id } },
  });
  expect(res.ok(), await res.text()).toBeTruthy();

  await page.goto("/");
  await page.locator("main:visible").getByRole("button", { name: "Catat transaksi" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Catatan").fill("GrabCar ke kantor");
  await expect(sheet.getByRole("button", { name: /Kategori \(aturan Grab\)\s*Transport/ })).toBeVisible();
});
