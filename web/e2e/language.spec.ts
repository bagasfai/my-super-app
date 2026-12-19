import { test as base, expect } from "@playwright/test";
import { test } from "./fixtures";

base("a first visit is in English", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "English" })).toHaveAttribute("aria-checked", "true");
});

base("signing up in English seeds English categories and English copy", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "No account yet? Sign up" }).click();
  await page.getByLabel("Nickname").fill("Bagas");
  await page.getByLabel("Email").fill(`e2e-en-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("rahasia123");
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page).toHaveURL(/\/wallet$/);
  await expect(page.getByText("No accounts yet.")).toBeVisible();

  const res = await page.request.get("/api/v1/finance/categories");
  const { categories } = (await res.json()) as { categories: { name: string }[] };
  expect(categories.map((c) => c.name)).toEqual(expect.arrayContaining(["Food & Drinks", "Salary"]));
});

base("the login page can switch to Indonesian before signing up", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("radio", { name: "Bahasa Indonesia" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await expect(page.getByRole("heading", { name: "Masuk" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Masuk" })).toBeVisible();
});

base("old Indonesian addresses move to the English routes", async ({ page }) => {
  for (const [from, to] of [["anggaran", "budget"], ["tagihan", "bills"], ["tabungan", "savings"], ["laporan", "reports"], ["pensiun", "retirement"], ["atur", "settings"], ["kategori", "category"]]) {
    const res = await page.request.get(`/${from}`, { maxRedirects: 0 });
    expect(res.status(), from).toBe(308);
    expect(res.headers()["location"], from).toBe(`/${to}`);
  }
});

test.describe("in English", () => {
  test.use({ lang: "en" });

  test("settings switches the whole app to Indonesian and remembers it on the account", async ({ page }) => {
    await page.goto("/settings");
    const main = page.locator("main:visible");
    await expect(main.getByRole("heading", { name: "Settings & backup" })).toBeVisible();
    await main.getByRole("radio", { name: "Bahasa Indonesia" }).click();
    await expect(main.getByRole("heading", { name: "Atur & backup" })).toBeVisible();
    await expect(page.getByRole("navigation").first()).toContainText("Anggaran");
    await expect.poll(async () => ((await (await page.request.get("/api/v1/me")).json()) as { prefs: { language?: string } }).prefs.language).toBe("id");

    await page.reload();
    await expect(main.getByRole("heading", { name: "Atur & backup" })).toBeVisible();
    await main.getByRole("radio", { name: "English" }).click();
    await expect(main.getByRole("heading", { name: "Settings & backup" })).toBeVisible();
  });

  test("money and dates read the English way, and server errors come back in English", async ({ page }) => {
    await page.goto("/wallet");
    const main = page.locator("main:visible");
    await main.getByRole("button", { name: "Add account" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Account name").fill("Cash");
    await sheet.getByLabel("Current balance (Rp)").fill("1250000");
    await expect(sheet.getByLabel("Current balance (Rp)")).toHaveValue("1,250,000");
    await sheet.getByRole("button", { name: "Add account" }).click();
    await expect(page.getByRole("status").getByText("Account Cash added")).toBeVisible();
    await expect(main).toContainText("1,250,000");

    const res = await page.request.post("/api/v1/finance/accounts", { data: { name: "Cash", kind: "cash", opening_balance: 0 } });
    expect(res.status()).toBe(422);
    const body = (await res.json()) as { error: { message: string; fields: Record<string, string> } };
    expect(body.error.message).toBe("Some fields need fixing");
    expect(body.error.fields.name).toBe("account name is already used");
  });

  test("an expense is recorded with English labels", async ({ page }) => {
    const res = await page.request.post("/api/v1/finance/accounts", { data: { name: "Cash", kind: "cash", opening_balance: 100_000 } });
    expect(res.ok()).toBeTruthy();
    await page.goto("/");
    await page.getByRole("button", { name: "Add transaction" }).click();
    const sheet = page.getByRole("dialog");
    for (const k of ["2", "5", "000"]) await sheet.getByRole("button", { name: k, exact: true }).click();
    await sheet.getByLabel("Note").fill("Noodles");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("main:visible").getByRole("button", { name: /Noodles/ })).toContainText("−25,000");
  });
});

