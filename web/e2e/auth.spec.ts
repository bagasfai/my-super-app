import { test, expect } from "@playwright/test";
import { useLanguage } from "./fixtures";

test.beforeEach(async ({ page, baseURL }) => {
  await useLanguage(page, "id", baseURL!);
});

test("signed-out visitor is sent to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("register from the login page lands on an empty wallet", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Belum punya akun? Daftar" }).click();
  await page.getByLabel("Nama panggilan").fill("Bagas");
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("rahasia123");
  await page.getByRole("button", { name: "Buat akun" }).last().click();
  await expect(page).toHaveURL(/\/wallet$/);
  await expect(page.getByText("Belum ada akun.")).toBeVisible();
});
