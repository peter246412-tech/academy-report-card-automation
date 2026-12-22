import { expect, test } from "@playwright/test";

const MENUS = [
  "홈",
  "학생관리",
  "반관리",
  "교재관리",
  "성적표 작성",
  "학습계획표",
  "시험지 만들기",
  "출력설정",
  "시스템 설정",
];
const LOCKED = "지난 분기 기록 · 읽기 전용";

test("모든 메뉴로 이동할 수 있다", async ({ page }) => {
  test.slow();
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "주 메뉴" });
  for (const name of MENUS) {
    await nav.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(nav.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  }
});

test("고른 분기가 메뉴를 옮겨도 유지되고 잠긴 분기를 안내한다", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("분기").locator("option:checked")).toHaveText("2026년 4분기");
  await expect(page.getByText(LOCKED)).toBeHidden();

  await page.getByLabel("분기").selectOption({ label: "2026년 3분기 (잠김)" });
  await expect(page).toHaveURL(/\?term=[0-9a-f-]{36}$/);
  await expect(page.getByText(LOCKED)).toBeVisible();
  const { search } = new URL(page.url());

  await page.getByRole("link", { name: "성적표 작성" }).click();
  await expect(page).toHaveURL(`/report-cards${search}`);
  await expect(page.getByText(LOCKED)).toBeVisible();

  // 학생관리는 분기와 관계없이 항상 현재 상태를 보여준다.
  await page.getByRole("link", { name: "학생관리" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "학생관리" })).toBeVisible();
  await expect(page.getByText(LOCKED)).toBeHidden();
});

test("휴대폰 너비에서 메뉴를 열어 이동하고 가로로 넘치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "메뉴 열기" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "반관리" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "반관리" })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("로그아웃하면 로그인 화면으로 간다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "미리보기" }).click();
  await page.getByRole("menuitem", { name: "로그아웃" }).click();
  await expect(page).toHaveURL("/login");
});
