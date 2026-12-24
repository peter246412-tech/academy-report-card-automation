import { expect, test, type Page } from "@playwright/test";

// 미리보기 DB 하나를 함께 쓰므로 테스트마다 다른 이름의 학생과 반을 만든다.

// 서버가 그린 버튼은 스크립트가 연결되기 전에도 보인다. 그때 누르면 클릭이 사라지므로 기다린다.
const visit = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

async function registerStudent(page: Page, name: string, regular?: string) {
  await visit(page, "/students");
  await page.getByRole("button", { name: "신입 등록" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("이름").fill(name);
  await dialog.getByLabel("등록일").fill("2026-09-01");
  if (regular) {
    const option = dialog.getByLabel("정규반").locator("option", { hasText: regular });
    await dialog.getByLabel("정규반").selectOption((await option.getAttribute("value"))!);
  }
  await dialog.getByRole("button", { name: "등록하기" }).click();
  await expect(dialog).toBeHidden();
}

const box = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const cell = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const saved = (page: Page) => expect(page.getByText("모두 저장됨")).toBeVisible();

async function openHistory(page: Page, name: string) {
  await visit(page, `/students?q=${name}&status=all`);
  await page.getByRole("link", { name: `${name} 반 이동 이력` }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

test("반 순서대로 박스에 담고, 담당과 학생 수를 보여준다", async ({ page }) => {
  await visit(page, "/students");
  const names = await page.locator("main section h2").allTextContents();
  const known = names.filter((name) =>
    ["Starter1", "Beginner1", "Beginner2", "Inter1"].includes(name),
  );
  expect(known).toEqual(["Starter1", "Beginner1", "Beginner2", "Inter1"]);
  expect(names.at(-1)).toBe("정규반 없음");
  await expect(box(page, "Beginner1")).toContainText("가상하나 원장님");
  await expect(box(page, "Beginner2")).toContainText("가상두리 조교");
  await expect(box(page, "Inter1")).toContainText(/학생 \d+명/);
});

test("정규반 칸에서 반을 고르면 그 박스로 옮겨 가고 이력이 남는다", async ({ page }) => {
  await registerStudent(page, "이동학생", "Beginner1");
  await expect(box(page, "Beginner1").getByLabel("이동학생 이름")).toBeVisible();
  await cell(page, "이동학생 정규반").selectOption({ label: "Beginner2" });
  await expect(page.getByText("이동학생 학생을 Beginner2 반으로 옮겼습니다.")).toBeVisible();
  await expect(box(page, "Beginner2").getByLabel("이동학생 이름")).toBeVisible();
  await expect(box(page, "Beginner1").getByLabel("이동학생 이름")).toHaveCount(0);
  await cell(page, "이동학생 문법반").selectOption({ label: "A" });
  await saved(page);
  await cell(page, "이동학생 문법반").selectOption("");
  await saved(page);

  await openHistory(page, "이동학생");
  const history = page.getByRole("region", { name: "반 이동 이력" });
  await expect(history.getByRole("row", { name: /Beginner1 2026. 09. 01. 2026/ })).toBeVisible();
  await expect(history.getByRole("row", { name: /Beginner2 .* 현재/ })).toBeVisible();
  await expect(page.locator("main form")).toHaveCount(0);
});

test("칸을 벗어나면 저절로 저장하고, 학부모 코드는 엄마 번호를 따라간다", async ({ page }) => {
  await registerStudent(page, "수정학생");
  await visit(page, "/students?q=수정");
  await cell(page, "수정학생 학년").selectOption("4");
  await cell(page, "수정학생 엄마 번호").fill("01012345678");
  await cell(page, "수정학생 엄마 번호").press("Enter");
  await expect(cell(page, "수정학생 엄마 번호")).toHaveValue("010-1234-5678");
  await expect(cell(page, "수정학생 학부모 코드")).toHaveValue("5678");
  await cell(page, "수정학생 학부모 코드").fill("9999");
  await cell(page, "수정학생 학부모 코드").blur();
  await saved(page);
  await page.getByLabel("수정학생 돌봄 픽업").check();
  await page.getByRole("button", { name: "수정학생 돌봄교실 적기" }).click();
  await page.getByRole("dialog").getByLabel("학교 이름").fill("가상초등학교");
  await page.keyboard.press("Tab");
  await saved(page);
  await page.keyboard.press("Escape");

  await page.reload({ waitUntil: "networkidle" });
  await expect(cell(page, "수정학생 학년")).toHaveValue("4");
  await expect(cell(page, "수정학생 학부모 코드")).toHaveValue("9999");
  await expect(page.getByRole("button", { name: "수정학생 돌봄교실 가상초등학교" })).toBeVisible();
  await cell(page, "수정학생 이름").fill("수정한학생");
  await cell(page, "수정학생 이름").press("Enter");
  await expect(cell(page, "수정한학생 이름")).toBeVisible();
});

test("저장에 실패하면 이유를 알리고 입력한 내용을 남긴다", async ({ page }) => {
  await registerStudent(page, "오류학생");
  await visit(page, "/students?q=오류학생");
  await cell(page, "오류학생 아빠 번호").fill("12");
  await cell(page, "오류학생 아빠 번호").blur();
  await expect(page.locator("main td").getByRole("alert")).toContainText("아빠 번호를 확인해 주세요");
  await expect(page.getByText("저장 실패 1칸")).toBeVisible();
  await expect(cell(page, "오류학생 아빠 번호")).toHaveValue("12");
  await cell(page, "오류학생 아빠 번호").fill("010 9876 5432");
  await cell(page, "오류학생 아빠 번호").blur();
  await saved(page);
  await expect(cell(page, "오류학생 아빠 번호")).toHaveValue("010-9876-5432");
});

test("여러 명을 골라 옮기고, 퇴원은 바로 하되 되돌릴 수 있다", async ({ page }) => {
  await registerStudent(page, "묶음하나", "Beginner1");
  await registerStudent(page, "묶음둘", "Inter1");
  await visit(page, "/students?q=묶음");
  await page.getByLabel("묶음하나 고르기").check();
  await page.getByLabel("묶음둘 고르기").check();
  const bar = page.getByRole("group", { name: "고른 학생" });
  await expect(bar).toContainText("2명 선택");
  await bar.getByLabel("옮길 반").selectOption({ label: "Beginner2" });
  await bar.getByRole("button", { name: "다른 반으로 옮기기" }).click();
  await expect(page.getByText("2명을 Beginner2 반으로 옮겼습니다.")).toBeVisible();
  await expect(
    box(page, "Beginner2").getByRole("checkbox", { name: /^묶음.* 고르기$/ }),
  ).toHaveCount(2);

  await page.getByLabel("Beginner2 모두 고르기").check();
  await bar.getByRole("button", { name: "퇴원" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("조건에 맞는 학생이 없습니다")).toBeVisible();
  await page.getByRole("button", { name: "되돌리기" }).click();
  await expect(
    box(page, "Beginner2").getByRole("checkbox", { name: /^묶음.* 고르기$/ }),
  ).toHaveCount(2);

  await cell(page, "묶음둘 상태").selectOption({ label: "퇴원" });
  await expect(cell(page, "묶음둘 이름")).toHaveCount(0);
  await page.getByLabel("재원상태").selectOption("withdrawn");
  await expect(cell(page, "묶음둘 이름")).toBeVisible();
});

test("맞는 학생이 있는 박스만 보이고, 검색 조건은 이력 화면에 다녀와도 남는다", async ({
  page,
}) => {
  await visit(page, "/students");
  await page.getByLabel("학년", { exact: true }).selectOption("5");
  await expect(box(page, "Beginner1")).toHaveCount(0);
  await page.getByRole("link", { name: "남궁시험 반 이동 이력" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "남궁시험" })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("학년", { exact: true })).toHaveValue("5");
  await expect(cell(page, "박샘플 이름")).toBeHidden();
});

test("명단을 붙여넣으면 문제 있는 줄을 빼고 등록한다", async ({ page }) => {
  await visit(page, "/students/import");
  await page
    .getByRole("textbox")
    .first()
    .fill(
      [
        "요일\t시간\t반 이름\t학생 이름",
        "월수\t3:30-5:00\tBeginner1\t명단하나",
        "화목\t3:30-5:00\tbeginner 2\t명단둘",
        "월수\t3:30-5:00\tBeginner1\t박샘플",
        "월수\t3:30-5:00\t없는반7\t명단셋",
      ].join("\n"),
    );
  await expect(page.getByLabel("박샘플 등록")).not.toBeChecked();
  await expect(page.getByLabel("명단셋 등록")).toBeDisabled();
  await page.getByRole("button", { name: "2명 등록하기" }).click();
  await expect(page.getByText("2명을 등록했습니다.")).toBeVisible();

  await visit(page, "/students?q=명단");
  await expect(page.getByRole("checkbox", { name: /^명단.* 고르기$/ })).toHaveCount(2);
});

test("반을 만들고 학생을 추가한 뒤에는 폐강할 수 없다", async ({ page }) => {
  await registerStudent(page, "추가학생");
  await visit(page, "/classes/new");
  await page.getByLabel("반 이름").fill("Advanced7");
  await page.getByLabel("레벨").selectOption({ label: "Advanced" });
  await page.getByRole("button", { name: "반 만들기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Advanced7" })).toBeVisible();

  const add = page.getByRole("form", { name: "학생 추가" });
  await add.getByLabel("학생 추가").selectOption({ label: "추가학생" });
  await add.getByRole("button", { name: "추가하기" }).click();
  await expect(page.getByRole("link", { name: "추가학생" })).toBeVisible();

  await page.getByRole("button", { name: "폐강하기" }).click();
  await expect(page.getByRole("dialog")).toContainText("학생 1명이 남아 있어");
});

test("같은 이름의 반은 만들 수 없다", async ({ page }) => {
  await visit(page, "/classes/new");
  await page.getByLabel("구분").selectOption({ label: "문법반" });
  await page.getByLabel("반 이름").fill("a");
  await page.getByRole("button", { name: "반 만들기" }).click();
  await expect(page.getByRole("alert").first()).toContainText("같은 이름의 반");
  await expect(page.getByLabel("반 이름")).toHaveValue("a");
});

test("휴대폰 너비에서 새 화면이 가로로 넘치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  for (const path of ["/", "/students", "/students/import", "/classes", "/classes/new"]) {
    await visit(page, path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
});

test("기록이 없는 학생은 바로 삭제하고, 기록이 있으면 퇴원 처리를 권한다", async ({ page }) => {
  await registerStudent(page, "삭제학생");
  await openHistory(page, "삭제학생");
  await page.getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("button", { name: "학생 삭제" }).click();
  await expect(page.getByRole("dialog").last()).toContainText("기록이 없는 학생입니다");
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page).toHaveURL(/\/students$/);
  await page.getByLabel("이름 검색").fill("삭제학생");
  await expect(page.getByText("조건에 맞는 학생이 없습니다")).toBeVisible();

  await registerStudent(page, "기록학생", "Beginner1");
  await visit(page, "/students?q=기록학생");
  await cell(page, "기록학생 정규반").selectOption({ label: "Beginner2" });
  await saved(page);
  await openHistory(page, "기록학생");
  await page.getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("button", { name: "학생 삭제" }).click();
  await expect(page.getByRole("dialog").last()).toContainText("퇴원 처리를 권장합니다");
  await expect(page.getByRole("dialog").last()).toContainText("지난 반 배정 이력 1건까지");
});

test("학생이 없는 반은 삭제하고, 학생이 있으면 이유를 알려준다", async ({ page }) => {
  await visit(page, "/classes/new");
  await page.getByLabel("반 이름").fill("Advanced8");
  await page.getByLabel("레벨").selectOption({ label: "Advanced" });
  await page.getByRole("button", { name: "반 만들기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Advanced8" })).toBeVisible();
  await page.getByRole("button", { name: "반 삭제" }).click();
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page).toHaveURL(/\/classes$/);
  await expect(page.getByRole("link", { name: "Advanced8" })).toHaveCount(0);

  await page.getByRole("link", { name: "Starter1", exact: true }).click();
  await page.getByRole("button", { name: "반 삭제" }).click();
  await expect(page.getByRole("dialog")).toContainText("명이 남아 있습니다");
  await expect(page.getByRole("button", { name: "삭제하기" })).toHaveCount(0);
});
