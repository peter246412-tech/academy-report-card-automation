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

async function openStudent(page: Page, name: string) {
  await page.getByLabel("이름 검색").fill(name);
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("신입을 등록하고 반을 옮기면 이력이 남는다", async ({ page }) => {
  await registerStudent(page, "이동학생", "Beginner1");
  await openStudent(page, "이동학생");

  const regular = page.getByRole("form", { name: "정규반" });
  await regular.getByLabel("정규반").selectOption({ label: "Beginner2 · 화목 · 3:30-5:00" });
  await regular.getByLabel("옮긴 날").fill("2026-10-05");
  await regular.getByRole("button", { name: "반 옮기기" }).click();

  const history = page.getByRole("region", { name: "반 배정 이력" });
  await expect(
    history.getByRole("row", { name: /Beginner1 2026. 09. 01. 2026. 10. 05./ }),
  ).toBeVisible();
  await expect(history.getByRole("row", { name: /Beginner2 2026. 10. 05. 현재/ })).toBeVisible();
});

test("기본 정보를 이어서 두 번 고쳐도 저장된다", async ({ page }) => {
  await registerStudent(page, "수정학생");
  await openStudent(page, "수정학생");
  const info = page.getByRole("region", { name: "기본 정보" });
  await info.getByLabel("학년").selectOption("4");
  await info.getByRole("button", { name: "저장하기" }).click();
  await expect(info.getByText("모두 저장됨")).toBeVisible();

  await info.getByLabel("이름").fill("수정한학생");
  await info.getByRole("button", { name: "저장하기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "수정한학생" })).toBeVisible();
  await expect(info.getByLabel("학년")).toHaveValue("4");
});

test("저장에 실패하면 이유를 알리고 입력한 내용을 남긴다", async ({ page }) => {
  await registerStudent(page, "오류학생", "Beginner1");
  await openStudent(page, "오류학생");
  const regular = page.getByRole("form", { name: "정규반" });
  await regular.getByLabel("정규반").selectOption({ label: "Beginner2 · 화목 · 3:30-5:00" });
  await regular.getByLabel("옮긴 날").fill("2026-08-01");
  await regular.getByRole("button", { name: "반 옮기기" }).click();
  await expect(regular.getByRole("alert")).toContainText("앞선 날짜");
  await expect(regular.getByLabel("옮긴 날")).toHaveValue("2026-08-01");
});

test("퇴원하면 반 배정이 끝나고 기본 목록에서 빠진다", async ({ page }) => {
  await registerStudent(page, "퇴원학생", "Starter1");
  await openStudent(page, "퇴원학생");
  await page.getByRole("button", { name: "퇴원 처리" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "퇴원 처리하기" }).click();
  await expect(page.getByText("하면 반을 배정할 수 있습니다")).toBeVisible();

  await visit(page, "/students?q=퇴원학생");
  await expect(page.getByText("조건에 맞는 학생이 없습니다")).toBeVisible();
  await page.getByLabel("재원상태").selectOption("withdrawn");
  await expect(page.getByRole("link", { name: "퇴원학생" })).toBeVisible();
});

test("검색 조건이 상세 화면에 다녀와도 남는다", async ({ page }) => {
  await visit(page, "/students");
  await page.getByLabel("학년").selectOption("5");
  await page.getByRole("link", { name: "남궁시험" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "남궁시험" })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("학년")).toHaveValue("5");
  await expect(page.getByRole("link", { name: "박샘플" })).toBeHidden();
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
  await expect(page.getByRole("table").getByRole("link", { name: /^명단/ })).toHaveCount(2);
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

test("연락처를 저장하면 번호 형식을 맞추고, 잘못된 번호는 막는다", async ({ page }) => {
  await registerStudent(page, "연락학생");
  await openStudent(page, "연락학생");
  const contact = page.getByRole("region", { name: "연락처" });
  const saveButton = contact.getByRole("button", { name: /저장/ });
  await contact.getByLabel("보호자 1 번호").fill("01012345678");
  await expect(contact.getByText("아직 저장하지 않았습니다")).toBeVisible();
  await contact.getByRole("button", { name: "보호자 번호 추가" }).click();
  await contact.getByLabel("보호자 2 관계").selectOption({ label: "아빠" });
  await contact.getByLabel("보호자 2 번호").fill("12");
  await contact.getByLabel("학교 돌봄교실에서 픽업").check();
  await contact.getByLabel("학교 이름").fill("가상초등학교");
  await contact.getByLabel("돌봄교실 전화번호").fill("021234567");
  await contact.getByLabel("내선 (반 번호)").fill("302");
  await saveButton.click();
  await expect(contact.getByRole("alert")).toContainText("보호자 전화번호를 확인해 주세요");
  await expect(contact.getByLabel("학교 이름")).toHaveValue("가상초등학교");

  await contact.getByLabel("보호자 2 번호").fill("010 9876 5432");
  await saveButton.click();
  await expect(contact.getByText("모두 저장됨")).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await expect(contact.getByLabel("보호자 1 번호")).toHaveValue("010-1234-5678");
  await expect(contact.getByLabel("보호자 2 관계")).toHaveValue("father");
  await expect(contact.getByLabel("보호자 2 번호")).toHaveValue("010-9876-5432");
  await expect(contact.getByLabel("돌봄교실 전화번호")).toHaveValue("02-123-4567");
  await expect(contact.getByLabel("내선 (반 번호)")).toHaveValue("302");
});

test("기록이 없는 학생은 바로 삭제하고, 기록이 있으면 퇴원 처리를 권한다", async ({ page }) => {
  await registerStudent(page, "삭제학생");
  await openStudent(page, "삭제학생");
  await page.getByRole("button", { name: "학생 삭제" }).click();
  await expect(page.getByRole("dialog")).toContainText("기록이 없는 학생입니다");
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page).toHaveURL(/\/students$/);
  await page.getByLabel("이름 검색").fill("삭제학생");
  await expect(page.getByText("조건에 맞는 학생이 없습니다")).toBeVisible();

  await registerStudent(page, "기록학생", "Beginner1");
  await openStudent(page, "기록학생");
  const regular = page.getByRole("form", { name: "정규반" });
  await regular.getByLabel("정규반").selectOption({ label: "Beginner2 · 화목 · 3:30-5:00" });
  await regular.getByRole("button", { name: "반 옮기기" }).click();
  await expect(page.getByRole("region", { name: "반 배정 이력" })).toContainText("Beginner2");
  await page.getByRole("button", { name: "학생 삭제" }).click();
  await expect(page.getByRole("dialog")).toContainText("퇴원 처리를 권장합니다");
  await expect(page.getByRole("dialog")).toContainText("지난 반 배정 이력 1건까지 함께 삭제됩니다");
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
