import { expect, test, type Page } from "@playwright/test";

// 미리보기 DB 하나를 함께 쓰므로 테스트마다 다른 이름을 쓴다.
const visit = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

async function addTeacher(page: Page, name: string) {
  await page.getByRole("button", { name: "선생님 추가" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("이름").fill(name);
  await dialog.getByRole("button", { name: "추가하기" }).click();
  await expect(dialog).toBeHidden();
}

async function addClass(page: Page, name: string) {
  await visit(page, "/classes/new");
  await page.getByLabel("구분").selectOption({ label: "문법반" });
  await page.getByLabel("반 이름").fill(name);
  await page.getByRole("button", { name: "반 만들기" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("이름만 등록한 선생님에게 반을 맡기면 이력이 남는다", async ({ page }) => {
  await addClass(page, "담당시험반");
  await visit(page, "/classes");
  await addTeacher(page, "이름만");

  await page.getByRole("button", { name: /^담당 미정/ }).click();
  await page.getByLabel("담당시험반 담당 선생님").selectOption({ label: "이름만" });
  // 담당이 정해지면 미정 목록에서 빠진다.
  await expect(page.getByRole("link", { name: "담당시험반" })).toBeHidden();

  await page.getByRole("button", { name: "이름만 1" }).click();
  await expect(page.getByRole("table").getByRole("link")).toHaveText(["담당시험반"]);

  await page.getByRole("link", { name: "담당시험반" }).click();
  await expect(
    page
      .getByRole("region", { name: "담당 변경 이력" })
      .getByRole("row", { name: /담당 미정 이름만 미리보기/ }),
  ).toBeVisible();

  // 상세 화면에서 돌아와도 고른 선생님이 유지된다.
  await page.goBack();
  await expect(page.getByRole("button", { name: "이름만 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("맡은 반이 있는 선생님은 목록에서 뺄 수 없다", async ({ page }) => {
  await visit(page, "/classes");
  await page.getByRole("button", { name: /^가상두리/ }).click();
  await page.getByRole("button", { name: "선생님 정보 수정" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "목록에서 빼기" }).click();
  await expect(dialog).toContainText("더 이상 나오지 않습니다");
  await dialog.getByRole("button", { name: "목록에서 빼기" }).click();
  await expect(dialog.getByRole("alert")).toContainText("담당하는 반이 남아 있습니다");
});

test("맡은 반이 없는 선생님은 목록에서 뺄 수 있다", async ({ page }) => {
  await visit(page, "/classes");
  await addTeacher(page, "그만둔선생");
  await page.getByRole("button", { name: "그만둔선생 0" }).click();
  await page.getByRole("button", { name: "선생님 정보 수정" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "목록에서 빼기" }).click();
  await page
    .getByRole("dialog", { name: /목록에서 뺄까요/ })
    .getByRole("button", { name: "목록에서 빼기" })
    .click();
  await expect(page.getByRole("button", { name: /^그만둔선생/ })).toHaveCount(0);
});

test("요일·시간 선택지를 바꾸면 반 추가 화면에 나온다", async ({ page }) => {
  await visit(page, "/classes");
  await page.getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("button", { name: "요일·시간 선택지" }).click();
  const dialog = page.getByRole("dialog");
  const days = dialog.getByLabel("요일");
  await days.fill(`${await days.inputValue()}\n토\n\n토`);
  await dialog.getByRole("button", { name: "저장하기" }).click();
  await expect(dialog).toBeHidden();

  await visit(page, "/classes/new");
  await expect(page.getByLabel("요일").locator("option", { hasText: /^토$/ })).toHaveCount(1);
});

test("출력 설정을 저장하면 다시 열어도 남는다", async ({ page }) => {
  await visit(page, "/settings");
  const form = page.getByRole("form", { name: "출력 설정" });
  await form.getByLabel("전화번호").fill("02-000-0000");
  await form.getByLabel("용지").selectOption("B5");
  await form.getByLabel("평균", { exact: true }).uncheck();
  await form.getByLabel("본문").fill("첫 줄\n둘째 줄");
  await form.getByRole("button", { name: "저장하기" }).click();
  await expect(form.getByText("모두 저장됨")).toBeVisible();

  await visit(page, "/settings");
  await expect(form.getByLabel("전화번호")).toHaveValue("02-000-0000");
  await expect(form.getByLabel("용지")).toHaveValue("B5");
  await expect(form.getByLabel("평균", { exact: true })).not.toBeChecked();
  await expect(form.getByLabel("본문")).toHaveValue("첫 줄\n둘째 줄");
});

test("로고를 올리고 지울 수 있고 다른 형식은 거절한다", async ({ page }) => {
  await visit(page, "/settings");
  const file = page.getByLabel("로고 파일");
  await file.setInputFiles({ name: "a.gif", mimeType: "image/gif", buffer: Buffer.from("GIF") });
  await expect(page.getByRole("alert").first()).toContainText("PNG나 JPG");

  await file.setInputFiles("public/logo.jpg");
  await expect(page.getByRole("img", { name: "등록한 로고" })).toBeVisible();
  await page.getByRole("button", { name: "로고 지우기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "지우기" }).click();
  await expect(page.getByRole("img", { name: "등록한 로고" })).toBeHidden();
});

test("직원을 추가하고 역할을 바꾸고 삭제하며, 마지막 원장은 바꿀 수 없다", async ({ page }) => {
  await visit(page, "/settings?tab=accounts");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "이메일로 직원 추가" }).click();
  await dialog.getByLabel("이름").fill("새직원");
  await dialog.getByLabel("구글 이메일").fill("New.Staff@example.com");
  await dialog.getByLabel(/^데스크실장/).check();
  await dialog.getByRole("button", { name: "추가하기" }).click();
  const row = page.getByRole("row", { name: /new.staff@example.com/ });
  await expect(row).toContainText("데스크실장");

  await row.getByRole("button", { name: "새직원 역할 바꾸기" }).click();
  await dialog.getByLabel(/^조교/).check();
  await dialog.getByRole("button", { name: "역할 바꾸기" }).click();
  await expect(row).toContainText("조교");

  await row.getByRole("button", { name: "새직원 삭제하기" }).click();
  await dialog.getByRole("button", { name: "삭제하기" }).click();
  await expect(row).toBeHidden();

  await page.getByRole("button", { name: "미리보기 역할 바꾸기" }).click();
  await dialog.getByLabel(/^선생님/).check();
  await dialog.getByRole("button", { name: "역할 바꾸기" }).click();
  await expect(dialog.getByRole("alert")).toContainText("원장 계정은 하나 이상");
});
