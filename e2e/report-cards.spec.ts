import { expect, test, type Page } from "@playwright/test";

// 미리보기 DB 하나를 함께 쓰므로 테스트마다 다른 반을 만든다. 시험은 미리 있는 2026년 4분기 중간을 쓴다.
const visit = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

const HEADER =
  'dnfl ,시간,반 이름,학생 이름,Writing(Alpha) 점수,Grammar 점수,Reading 점수,"Listening,Speaking 점수",Vocabulary,Homework,Participation,Vocabulary 교재명,Writing/Grammar 교재명,Reading/Listening 교재명,Grammar 평균그룹,Grade,Writing Comment,Grammar Comment,Reading Comment,Listening Comment,학생ID';
type Row = {
  name: string;
  writing?: string;
  grammar?: string;
  reading?: string;
  group?: string;
  comment?: string;
  id?: string;
};
const csv = (className: string, rows: Row[]) =>
  [
    HEADER,
    ...rows.map((row) =>
      [
        "월수",
        "3:30-5:00",
        className,
        row.name,
        row.writing,
        row.grammar,
        row.reading,
        "",
        "Good",
        "",
        "",
        "가상 교재",
        "",
        "",
        row.group,
        "3",
        row.comment,
        "",
        "",
        "",
        row.id,
      ].join(","),
    ),
  ].join("\n");

async function openMidterm(page: Page, path = "") {
  await visit(page, "/report-cards");
  await page.getByRole("navigation", { name: "시험" }).getByRole("link", { name: /^중간/ }).click();
  await expect(page.getByRole("link", { name: /^중간/ })).toHaveAttribute("aria-current", "page");
  if (path) await page.getByRole("link", { name: path, exact: true }).click();
}

async function chooseCsv(page: Page, content: string) {
  await openMidterm(page);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("link", { name: "기존 성적 가져오기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "기존 성적 가져오기" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page
    .getByLabel("성적 파일")
    .setInputFiles({ name: "scores.csv", mimeType: "text/csv", buffer: Buffer.from(content) });
}

async function importClass(page: Page, className: string, rows: Row[]) {
  await chooseCsv(page, csv(className, rows));
  await page.getByRole("button", { name: `${rows.length}명 저장` }).click();
  await expect(page.getByText(`${rows.length}명의 성적을 저장했습니다`)).toBeVisible();
}

async function openClass(page: Page, className: string) {
  await openMidterm(page, className);
  await expect(page.getByRole("heading", { level: 1, name: className })).toBeVisible();
  await page.waitForLoadState("networkidle");
}
const saved = (page: Page) => expect(page.getByText("모두 저장됨")).toBeVisible();

test("시험을 만들고 반을 시작하면 재원생으로 입력 표가 생긴다", async ({ page }) => {
  await visit(page, "/report-cards");
  await page.getByRole("button", { name: "시험 만들기" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("성적표 제목")).toHaveValue(
    "English Achievement Report – 2nd Semester Finalterm 2026",
  );
  await expect(dialog.getByLabel("성적표에 적을 달")).toHaveValue("2026-12");
  await dialog.getByRole("button", { name: "시험 만들기" }).click();
  await expect(page.getByRole("link", { name: /^기말/ })).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "Starter1 입력 시작" }).click();
  await dialog.getByLabel("Grammar").uncheck();
  await dialog.getByRole("button", { name: "입력 표 만들기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Starter1" })).toBeVisible();
  await expect(page.getByLabel("이예시 Writing(Alpha) 미입력")).toBeVisible();
  await expect(page.getByLabel(/이예시 Grammar/)).toHaveCount(0);
  await page.getByRole("button", { name: "학년 · 교재" }).click();
  await expect(page.getByLabel("이예시 Vocabulary 교재")).toHaveValue("가상 단어 1");
});

test("0점·결시·빈칸을 구분해 저장하고 평균과 미입력을 바로 보여준다", async ({ page }) => {
  await importClass(page, "Starter71", [
    { name: "입력하나", writing: "80" },
    { name: "입력둘", reading: "70" },
    { name: "입력셋" },
  ]);
  await openClass(page, "Starter71");
  const cell = (name: string) => page.getByLabel(new RegExp(`^${name}( 미입력)?$`));

  // Enter는 아래 칸, 화살표는 옆 칸으로 간다. 이름순: 입력둘, 입력셋, 입력하나.
  await cell("입력둘 Writing\\(Alpha\\)").click();
  await page.keyboard.type("0");
  await page.keyboard.press("Enter");
  await page.keyboard.type("x");
  await page.keyboard.press("ArrowRight");
  await expect(cell("입력셋 Reading")).toBeFocused();
  await page.keyboard.type("101");
  await expect(page.getByRole("alert").first()).toContainText("입력셋 Reading");
  await expect(page.getByText("저장하지 않은 칸 1개")).toBeVisible();

  const averages = page.getByRole("row", { name: /^평균/ });
  // (0 + 80) / 2
  await expect(averages).toContainText("40.0");
  await cell("입력셋 Reading").fill("");
  await saved(page);

  await page.reload({ waitUntil: "networkidle" });
  await expect(cell("입력둘 Writing\\(Alpha\\)")).toHaveValue("0");
  await expect(cell("입력셋 Writing\\(Alpha\\)")).toHaveValue("X");
  await expect(cell("입력셋 Reading")).toHaveValue("");
  // 칸을 누르면 마지막으로 고친 사람을 보여준다.
  await cell("입력둘 Reading").click();
  await expect(page.getByText(/^입력둘 마지막 수정 미리보기/)).toBeVisible();

  await page.getByLabel(/^미입력만 보기/).check();
  await expect(page.getByRole("row", { name: /^입력둘/ })).toBeHidden();
  await expect(page.getByRole("row", { name: /^입력셋/ })).toBeVisible();
});

test("엑셀에서 복사한 여러 칸을 붙여넣는다", async ({ page }) => {
  await importClass(page, "Starter72", [
    { name: "붙임가", writing: "1", reading: "1" },
    { name: "붙임나", writing: "1", reading: "1" },
  ]);
  await openClass(page, "Starter72");
  await page.getByLabel("붙임가 Writing(Alpha)").evaluate((element) => {
    const data = new DataTransfer();
    data.setData("text/plain", "91\t92\tperfect\r\n81.5\tX\t모름\r\n");
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.getByText("고를 수 없는 값 1개")).toBeVisible();
  await saved(page);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByLabel("붙임가 Reading")).toHaveValue("92");
  await expect(page.getByLabel("붙임가 Vocabulary")).toHaveValue("Perfect");
  await expect(page.getByLabel("붙임나 Writing(Alpha)")).toHaveValue("81.5");
  await expect(page.getByLabel("붙임나 Reading")).toHaveValue("X");
  await expect(page.getByLabel("붙임나 Vocabulary")).toHaveValue("Good");
});

test("두 사람이 같은 칸을 고치면 덮어쓰지 않고 고르게 한다", async ({ page, context }) => {
  await importClass(page, "Starter73", [{ name: "동시수정", writing: "50" }]);
  await openClass(page, "Starter73");
  const other = await context.newPage();
  await other.goto(page.url(), { waitUntil: "networkidle" });

  const mine = page.getByLabel("동시수정 Writing(Alpha)");
  const theirs = other.getByLabel("동시수정 Writing(Alpha)");
  await theirs.fill("60");
  await saved(other);
  await expect(other.getByRole("row", { name: /^평균/ })).toContainText("60.0");
  await mine.fill("70");
  await expect(page.getByRole("alert").first()).toContainText("“60”(으)로 바뀌었습니다");
  await expect(mine).toHaveValue("70");
  await page.getByRole("button", { name: "내 입력 저장" }).click();
  await saved(page);
  await other.reload({ waitUntil: "networkidle" });
  await expect(theirs).toHaveValue("70");
});

test("코멘트를 저장하고, AI 키가 없으면 이유를 알려준다", async ({ page }) => {
  await importClass(page, "Starter74", [
    { name: "코멘트생", writing: "50", comment: "가져온 코멘트" },
  ]);
  await openClass(page, "Starter74");
  await page.getByRole("button", { name: "코멘트", exact: true }).click();
  const comment = page.getByLabel("코멘트생 Writing(Alpha) 코멘트");
  await expect(comment).toHaveValue("가져온 코멘트");
  await comment.fill("첫 줄\n둘째 줄");
  await saved(page);
  await expect(page.getByRole("button", { name: "코멘트 전체 AI로 다듬기" })).toBeDisabled();
  await expect(page.getByText("AI 다듬기가 아직 연결되지 않았습니다")).toBeVisible();

  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "코멘트", exact: true }).click();
  await expect(comment).toHaveValue("첫 줄\n둘째 줄");
});

test("문법반 화면에서 넣은 Grammar 점수가 정규반에도 나온다", async ({ page }) => {
  await importClass(page, "Inter75", [
    { name: "문법가", writing: "50", grammar: "60", group: "시험문법" },
    { name: "문법나", writing: "50", group: "시험문법" },
  ]);
  await openClass(page, "Inter75");
  await expect(page.getByRole("row", { name: /^평균/ })).toContainText("시험문법 60.0");

  await openMidterm(page, "시험문법");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("문법나 Grammar 미입력").fill("81");
  await saved(page);
  // (60 + 81) / 2 = 70.5
  await expect(page.getByRole("row", { name: /^평균/ })).toContainText("70.5");
  await openClass(page, "Inter75");
  await expect(page.getByLabel("문법나 Grammar")).toHaveValue("81");
});

test("미입력이 있으면 시상을 확정할 수 없고, 공동 순위는 모두 시상한다", async ({ page }) => {
  await importClass(page, "Inter76", [
    { name: "시상가", writing: "90", reading: "90" },
    { name: "시상나", writing: "100", reading: "70" },
    { name: "시상다", writing: "85", reading: "85" },
    { name: "시상라", writing: "100", reading: "X" },
    { name: "시상마", writing: "60" },
  ]);
  await openClass(page, "Inter76");
  await page.getByRole("button", { name: "시상" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Inter76 시상" })).toBeVisible();
  await expect(page.getByText(/확정할 수 없습니다: 시상마/)).toBeVisible();
  const confirm = page.getByRole("button", { name: "시상 확정하기" });
  await expect(confirm).toBeDisabled();

  await page.getByRole("link", { name: "성적 입력" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("시상마 Reading 미입력").fill("60");
  // 저장을 기다리지 않고 넘어가도 저장한 뒤 이동한다.
  await page.getByRole("button", { name: "시상" }).click();
  await page.getByLabel("시상 순위").fill("2");
  await expect(page.getByText("시상 대상 3명")).toBeVisible();
  await expect(page.getByRole("cell", { name: /^\d위$/ })).toHaveText(["1위", "2위", "2위", "4위"]);
  await expect(page.getByRole("row", { name: /^결시 있음 시상라/ })).toBeVisible();

  await page.getByRole("link", { name: "순위표 인쇄" }).click();
  const sheet = page.getByRole("group", { name: "순위표 1쪽" });
  await expect(sheet).toContainText("Inter76 총점 순위표");
  await expect(sheet.getByRole("row", { name: /^2위 시상다 .*시상$/ })).toBeVisible();
  await expect(sheet.getByRole("row", { name: /^– 시상라 .*결시 있음$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "1장 인쇄하기" })).toBeEnabled();
  await page.getByRole("link", { name: "← 시상" }).click();
  await page.getByLabel("시상 순위").fill("2");
  await confirm.click();
  await expect(page.getByRole("dialog")).toContainText(
    "시상 대상은 3명입니다: 1위 시상가, 2위 시상나, 2위 시상다.",
  );
  await page.getByRole("button", { name: "확정하기", exact: true }).click();
  const list = page.getByRole("region", { name: "확정한 시상" });
  await expect(list).toContainText("1위 시상가 · 2위 시상나 · 2위 시상다");

  await page.getByRole("link", { name: "성적 입력" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("시상마 Reading").fill("100");
  await page.getByRole("button", { name: "시상" }).click();
  await expect(list).toContainText("확정한 뒤 점수나 대상 학생이 바뀌었습니다");
  await expect(list).toContainText("1위 시상가 · 2위 시상나 · 2위 시상다");
});

test("문법반이 없는 학생의 Grammar는 해당 없음으로 두고 총점 시상에서만 뺀다", async ({ page }) => {
  await importClass(page, "Inter80", [
    { name: "문법듣는생", writing: "80", grammar: "80", group: "해당문법" },
    { name: "문법없는생", writing: "95" },
  ]);
  await openClass(page, "Inter80");
  await expect(page.getByRole("row", { name: /^문법없는생/ })).toContainText("해당 없음");
  await expect(page.getByText("0명", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "시상" }).click();
  await expect(page.getByRole("row", { name: /^Grammar 해당 없음 문법없는생/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: /^\d위$/ })).toHaveText(["1위"]);
  await page.getByRole("link", { name: "평균" }).click();
  await expect(page.getByRole("row", { name: /^1위 문법없는생/ })).toContainText("95.0");
});

test("학생을 대상에서 뺐다가 다시 넣어도 점수가 남는다", async ({ page }) => {
  await importClass(page, "Starter77", [
    { name: "제외생", writing: "10" },
    { name: "남는생", writing: "90" },
  ]);
  await openClass(page, "Starter77");
  await page.getByRole("button", { name: "응시 학생" }).click();
  await page.getByRole("button", { name: "제외생 빼기" }).click();
  await expect(page.getByRole("button", { name: "제외생 넣기" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("row", { name: /^평균/ })).toContainText("90.0");
  await page.getByRole("button", { name: "응시 학생" }).click();
  await page.getByRole("button", { name: "제외생 넣기" }).click();
  await expect(page.getByRole("button", { name: "제외생 빼기" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("제외생 Writing(Alpha)")).toHaveValue("10");
  await expect(page.getByRole("row", { name: /^평균/ })).toContainText("50.0");
});

test("파일의 잘못된 점수를 막고, 다시 올려도 학생이 늘지 않는다", async ({ page }) => {
  const rows = [
    { name: "이관가", writing: "90", id: "WP-E2E-1" },
    { name: "이관나", writing: "80", id: "WP-E2E-2" },
  ];
  await chooseCsv(page, csv("Inter78", [rows[0], { ...rows[1], writing: "120" }]));
  await expect(page.getByText(/점수를 확인해 주세요 \(120\)/)).toBeVisible();
  await expect(page.getByRole("button", { name: "1명 저장" })).toBeDisabled();

  await page.getByLabel("성적 파일").setInputFiles({
    name: "fixed.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv("Inter78", rows)),
  });
  await expect(page.getByText("함께 만들 반 1개")).toBeVisible();
  await page.getByRole("button", { name: "2명 저장" }).click();
  await expect(page.getByText("새로 등록한 학생은 2명입니다")).toBeVisible();

  await chooseCsv(page, csv("Inter78", [{ ...rows[0], writing: "95" }, rows[1]]));
  await expect(page.getByText("기존 학생 2명 · 새 학생 0명")).toBeVisible();
  await page.getByLabel(/이미 입력된 값과 다른 1칸/).check();
  await page.getByRole("button", { name: "2명 저장" }).click();
  await expect(page.getByText("새로 등록한 학생은 0명입니다")).toBeVisible();
  await openClass(page, "Inter78");
  await expect(page.getByLabel("이관가 Writing(Alpha)")).toHaveValue("95");
});

test("동명이인은 직접 골라야 저장된다", async ({ page }) => {
  // 김가상은 미리보기 데이터에 두 명 있다.
  await chooseCsv(page, csv("Inter79", [{ name: "김가상", writing: "90" }]));
  await expect(page.getByRole("button", { name: "0명 저장" })).toBeDisabled();
  await page.getByLabel("2번째 줄 김가상 학생 확인").selectOption({ label: "새 학생으로 등록" });
  await expect(page.getByRole("button", { name: "1명 저장" })).toBeEnabled();
});

/** 인쇄 버튼이 부르는 브라우저 인쇄와 같은 방식으로 PDF를 만들어 쪽수를 센다. */
async function pdfPages(page: Page) {
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  return pdf.match(/\/Type\s*\/Page\b/g)?.length;
}

test("성적표는 한 명에 한 장씩 인쇄되고, 빠진 내용을 먼저 알려준다", async ({ page }) => {
  await importClass(page, "Beginner31", [
    { name: "인쇄하나", writing: "80", grammar: "70", reading: "90", group: "A", comment: "잘함" },
    {
      name: "인쇄둘",
      writing: "60",
      grammar: "X",
      reading: "X",
      group: "A",
      comment: "가".repeat(600),
    },
    {
      name: "인쇄길다",
      writing: "60",
      grammar: "X",
      reading: "X",
      group: "A",
      comment: "가".repeat(4000),
    },
    { name: "인쇄없음", writing: "X", grammar: "X", reading: "X", group: "A" },
  ]);
  await openMidterm(page);
  await page.getByRole("link", { name: "Beginner31 성적표 인쇄" }).click();
  const checks = page.getByRole("status").filter({ hasText: "인쇄에서 빠지는" });
  await expect(checks).toContainText("한 장에 들어가지 않아 인쇄에서 빠지는 학생 1명인쇄길다");
  await expect(checks).toContainText("점수가 하나도 없어 인쇄에서 빠지는 학생 1명인쇄없음");
  await expect(checks).toContainText("코멘트가 빈 학생 1명인쇄하나(Grammar, Reading)");
  await expect(checks).toContainText("시상 미확정");
  await expect(page.getByRole("button", { name: "2장 인쇄하기" })).toBeEnabled();
  expect(await pdfPages(page)).toBe(2);
  // PDF 파일 이름은 문서 제목을 따른다.
  await expect(page).toHaveTitle("2026년 10월_Beginner31_영어성적표");

  await page.getByLabel("인쇄할 학생").selectOption({ label: "인쇄하나" });
  await expect(page.getByRole("button", { name: "1장 인쇄하기" })).toBeEnabled();
  await expect(page).toHaveTitle("2026년 10월_Beginner31_인쇄하나_영어성적표");
  expect(await pdfPages(page)).toBe(1);
});

test("확정한 시상만 상장으로 인쇄한다", async ({ page }) => {
  await importClass(page, "Beginner32", [
    { name: "상장하나", writing: "90", grammar: "90", reading: "90", group: "A" },
    { name: "상장둘", writing: "80", grammar: "80", reading: "80", group: "A" },
  ]);
  await openClass(page, "Beginner32");
  await page.getByRole("button", { name: "시상" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Beginner32 시상" })).toBeVisible();
  await visit(page, page.url().replace("/awards", "/awards/print"));
  await expect(page.getByText("아직 확정한 시상이 없습니다")).toBeVisible();

  await page.getByRole("link", { name: "← 시상" }).click();
  await page.getByLabel("시상 순위").fill("1");
  await page.getByRole("button", { name: "시상 확정하기" }).click();
  await page.getByRole("button", { name: "확정하기", exact: true }).click();
  await page.getByRole("link", { name: "상장 인쇄" }).click();
  await expect(page.getByRole("button", { name: "1장 인쇄하기" })).toBeEnabled();
  await expect(page.getByRole("group", { name: "상장하나 총점 상장" })).toContainText("총점 1위");
  expect(await pdfPages(page)).toBe(1);
});

test("잠긴 분기에서는 시험을 만들 수 없다", async ({ page }) => {
  await visit(page, "/report-cards");
  await page.getByRole("combobox", { name: "분기" }).selectOption({ label: "2026년 3분기 (잠김)" });
  await expect(page.getByText("이 분기에는 시험 기록이 없습니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "시험 만들기" })).toHaveCount(0);
});
