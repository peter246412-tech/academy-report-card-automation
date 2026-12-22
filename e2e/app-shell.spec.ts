import { expect, test } from "@playwright/test";

const LOCKED = "지난 분기 기록 · 읽기 전용";

test("사이드바 메뉴와 홈 바로가기로 모든 화면에 간다", async ({ page }) => {
  test.slow();
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "주 메뉴" });
  await expect(nav.getByRole("link")).toHaveText(["학생관리", "반 · 선생님 관리", "교재관리"]);
  for (const name of ["학생관리", "반 · 선생님 관리", "교재관리"]) {
    await nav.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(nav.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  }

  await page.getByRole("link", { name: "설정", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "설정" })).toBeVisible();

  const shortcuts = page.getByRole("list", { name: "바로가기" });
  for (const name of ["학생관리", "성적표 작성", "학습계획표", "시험지 만들기"]) {
    await page.getByRole("link", { name: "월드프렙학원 홈" }).click();
    await shortcuts.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  }
});

test("고른 분기가 화면을 옮겨도 유지되고 잠긴 분기를 안내한다", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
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

test("휴대폰에서는 메뉴가 본문 위에 놓이고 가로로 넘치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "주 메뉴" });
  await nav.getByRole("link", { name: "반 · 선생님 관리" }).click();
  const heading = page.getByRole("heading", { level: 1, name: "반 · 선생님 관리" });
  await expect(heading).toBeVisible();
  const navBox = (await nav.boundingBox())!;
  expect(navBox.y + navBox.height).toBeLessThan((await heading.boundingBox())!.y);
  for (const path of ["/classes", "/settings", "/settings?tab=accounts"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
});

test("로그아웃하면 로그인 화면으로 간다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "로그아웃" }).click();
  await expect(page).toHaveURL("/login");
});
