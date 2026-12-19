import { test, expect, seedAccount } from "./fixtures";

const jakartaToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

test("see where the money went this period, and hide a tag", async ({ page }) => {
  const acc = await seedAccount(page, { name: "GoPay", kind: "ewallet", opening_balance: 3_000_000 });
  const { categories } = await (await page.request.get("/api/v1/finance/categories")).json();
  const cat = (n: string) => categories.find((c: { name: string }) => c.name === n).id as string;
  const tag = await (await page.request.post("/api/v1/tags", { data: { name: "liburan" } })).json();
  const today = jakartaToday();
  for (const [c, amount, note, tags] of [
    ["Makan & Minum", -45_000, "Makan siang", []],
    ["Belanja", -750_000, "Sepatu lari", []],
    ["Hiburan & Sosial", -300_000, "Tiket konser", [tag.id]],
  ] as const) {
    const res = await page.request.post("/api/v1/finance/transactions", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: { kind: "expense", amount, account_id: acc.id, category_id: cat(c), txn_date: today, note, tag_ids: tags },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }

  await page.goto("/reports");
  const main = page.locator("main:visible");
  await expect(main.getByText("1.095.000").first()).toBeVisible();
  await expect(main.getByText("Belum ada periode lengkap sebelumnya", { exact: false })).toBeVisible();
  await expect(main.locator(".cat-row").first()).toContainText("Belanja");
  await expect(main.locator(".top-list li").first()).toContainText("Sepatu lari");
  await expect(main.getByRole("img", { name: /Arus kas/ })).toBeVisible();

  await main.getByRole("button", { name: "#liburan" }).click();
  await expect(main.getByText("795.000").first()).toBeVisible();
  await expect(main.locator(".cat-row", { hasText: "Hiburan & Sosial" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
