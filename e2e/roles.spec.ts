import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// 미리보기에서는 preview_role 쿠키로 역할을 바꾼다. 실제 차단은 supabase/tests/roles.test.ts에서 확인한다.
const visit = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });
const as = (context: BrowserContext, role: string, baseURL?: string) =>
  context.addCookies([{ name: "preview_role", value: role, url: baseURL! }]);

test("승인 대기 중인 사람은 대기 화면만 보고, 원장이 승인하면 직원이 된다", async ({
  page,
  context,
  baseURL,
}) => {
  await as(context, "waiting", baseURL);
  await visit(page, "/students");
  await expect(page).toHaveURL("/not-approved");
  await expect(page.getByRole("heading", { name: "승인을 기다리고 있습니다" })).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(0);

  await as(context, "admin", baseURL);
  await visit(page, "/");
  await page.getByRole("link", { name: "승인 대기 1" }).click();
  await page.getByRole("button", { name: "가상대기 승인하기" }).click();
  const dialog = page.getByRole("dialog");
  // 역할을 고르지 않으면 승인되지 않는다.
  await dialog.getByRole("button", { name: "승인하기" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/^조교/).check();
  await dialog.getByRole("button", { name: "승인하기" }).click();
  await expect(page.getByRole("row", { name: /^가상대기/ })).toContainText("조교");
  await expect(page.getByRole("button", { name: "가상대기 승인하기" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^승인 대기/ })).toHaveCount(0);
  // 조교도 반을 맡으므로 담당 목록에 저절로 나온다.
  await visit(page, "/classes");
  await expect(page.getByRole("button", { name: "가상대기 · 조교 0" })).toBeVisible();
});

test("선생님은 성적을 다루고 학생 정보와 반은 보기만 한다", async ({ page, context, baseURL }) => {
  await as(context, "teacher", baseURL);
  await visit(page, "/students");
  await expect(page.getByRole("button", { name: "신입 등록" })).toHaveCount(0);
  await page.getByRole("link", { name: "박샘플" }).click();
  await expect(
    page.getByRole("region", { name: "연락처" }).getByLabel("보호자 1 번호"),
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: /저장|퇴원/ })).toHaveCount(0);

  for (const path of ["/classes/new", "/students/import"]) {
    await visit(page, path);
    await expect(page.getByText(/계정만 할 수 있습니다/)).toBeVisible();
    await expect(page.locator("main form, main textarea")).toHaveCount(0);
  }
  await visit(page, "/classes");
  await expect(page.getByRole("link", { name: "반 추가" })).toHaveCount(0);
  await expect(page.getByLabel("Starter1 담당")).toHaveCount(0);

  await visit(page, "/report-cards");
  await expect(page.getByRole("button", { name: "더 보기" })).toBeVisible();
  await visit(page, "/");
  await expect(page.getByRole("button", { name: "분기 관리" })).toHaveCount(0);
  await visit(page, "/settings");
  await expect(page.getByLabel("학원 이름")).toBeDisabled();
  await visit(page, "/settings?tab=accounts");
  await expect(page.getByRole("button", { name: /역할|삭제|추가|승인/ })).toHaveCount(0);
});

test("데스크실장은 학생 정보와 반을 고치고 성적은 보기만 한다", async ({
  page,
  context,
  baseURL,
}) => {
  await as(context, "desk", baseURL);
  await visit(page, "/students");
  await expect(page.getByRole("button", { name: "신입 등록" })).toBeVisible();
  await page.getByRole("link", { name: "한미정" }).click();
  const contact = page.getByRole("region", { name: "연락처" });
  await contact.getByLabel("보호자 1 번호").fill("01000000000");
  await contact.getByRole("button", { name: "저장하기" }).click();
  await expect(contact.getByText("모두 저장됨")).toBeVisible();
  await expect(contact).toContainText("가상데스크");

  await visit(page, "/classes");
  await expect(page.getByRole("link", { name: "반 추가" })).toBeVisible();
  await page.getByLabel("Inter1 담당").selectOption({ label: "가상조교 · 조교" });
  await expect(page.getByRole("button", { name: "가상조교 · 조교 1" })).toBeVisible();
  await visit(page, "/settings");
  await expect(page.getByLabel("학원 이름")).toBeDisabled();

  await visit(page, "/report-cards");
  await expect(page.getByRole("button", { name: /시험 만들기|더 보기|입력 시작/ })).toHaveCount(0);
  await visit(page, "/report-cards/import");
  await expect(page.getByText(/계정만 할 수 있습니다/)).toBeVisible();
});

test("조교는 선생님과 똑같이 성적을 다루고 학생 정보는 보기만 한다", async ({
  page,
  context,
  baseURL,
}) => {
  await as(context, "assistant", baseURL);
  await visit(page, "/students");
  await expect(page.getByRole("button", { name: "신입 등록" })).toHaveCount(0);
  await visit(page, "/report-cards");
  await page.getByRole("link", { name: /^중간/ }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Beginner2 입력 시작" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "입력 표 만들기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Beginner2" })).toBeVisible();

  await page.getByLabel(/^정연습 Writing/).fill("77");
  await page.getByLabel("정연습 Vocabulary", { exact: true }).last().selectOption("Good");
  await expect(page.getByText("모두 저장됨")).toBeVisible();
  await expect(page.getByText(/^정연습 마지막 수정 가상조교/)).toBeVisible();
  await page.getByRole("button", { name: "코멘트", exact: true }).click();
  await page.getByLabel(/^정연습 Writing.* 코멘트$/).fill("가상 코멘트");
  await expect(page.getByText("모두 저장됨")).toBeVisible();
  await page.getByRole("button", { name: "시상" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Beginner2 시상" })).toBeVisible();
  await expect(page.getByRole("button", { name: /확정/ }).first()).toBeVisible();
});
