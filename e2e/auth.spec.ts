import { expect, test } from "@playwright/test";

for (const path of ["/", "/students", "/report-cards?term=any", "/not-approved"]) {
  test(`로그인하지 않으면 ${path} 대신 로그인 화면을 보여준다`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
    await expect(page.getByRole("button", { name: "구글 계정으로 로그인하기" })).toBeVisible();
  });
}

test("위조한 로그인 쿠키로는 들어갈 수 없다", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "sb-127-auth-token", value: "forged", url: baseURL! }]);
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

test("구글이 아닌 계정의 가입이 막히면 이유를 알려준다", async ({ page }) => {
  await page.goto("/auth/callback?error=server_error&error_description=google_only");
  await expect(page).toHaveURL("/login?error=google-only");
  await expect(page.getByText("구글 계정으로만 로그인할 수 있습니다")).toBeVisible();
});
