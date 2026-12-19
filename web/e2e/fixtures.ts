import { test as base, expect, type Page } from "@playwright/test";

type AccountSeed = { name: string; kind: string; opening_balance: number; credit_limit?: number; opening_date?: string };

export type Lang = "en" | "id";

export async function useLanguage(page: Page, lang: Lang, baseURL: string) {
  await page.context().addCookies([{ name: "lang", value: lang, url: baseURL }]);
  await page.addInitScript((l) => {
    if (!localStorage.getItem("lang")) localStorage.setItem("lang", l);
  }, lang);
}

export async function signUp(page: Page, language: Lang = "id") {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const res = await page.request.post("/api/v1/auth/register", {
    data: { email, password: "rahasia123", display_name: "Tester", timezone: "Asia/Jakarta", language },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return email;
}

export async function seedAccount(page: Page, a: AccountSeed) {
  const res = await page.request.post("/api/v1/finance/accounts", { data: a });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as { id: string; name: string };
}

export async function expenseCategoryId(page: Page) {
  const res = await page.request.get("/api/v1/finance/categories");
  const { categories } = (await res.json()) as { categories: { id: string; kind: string; system_key: string | null }[] };
  return categories.find((c) => c.kind === "expense" && !c.system_key)!.id;
}

export async function typeAmount(page: Page, digits: string[]) {
  const sheet = page.getByRole("dialog");
  for (const k of digits) await sheet.getByRole("button", { name: k, exact: true }).click();
}

export async function saveSheet(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

// Most specs read the Indonesian copy; an English spec sets test.use({ lang: "en" }).
export const test = base.extend<{ lang: Lang; user: string }>({
  lang: ["id", { option: true }],
  user: [
    async ({ page, lang, baseURL }, use) => {
      await useLanguage(page, lang, baseURL!);
      await use(await signUp(page, lang));
    },
    { auto: true },
  ],
});

export { expect };
