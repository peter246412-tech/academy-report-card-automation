import { expect, test } from "@playwright/test";

for (const path of ["/", "/students", "/report-cards?term=any", "/not-approved"]) {
  test(`로그인하지 않으면 ${path} 대신 로그인 화면을 보여준다`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
    await expect(page.getByRole("button", { name: "Google 계정으로 로그인" })).toBeVisible();
  });
}

test("위조한 로그인 쿠키로는 들어갈 수 없다", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "sb-127-auth-token", value: "forged", url: baseURL! }]);
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

test("승인되지 않은 계정의 가입이 막히면 이유를 알려준다", async ({ page }) => {
  await page.goto("/auth/callback?error=server_error&error_description=staff_not_approved");
  await expect(page).toHaveURL("/login?error=not-approved");
  await expect(page.getByText("승인되지 않은 계정입니다")).toBeVisible();
});
