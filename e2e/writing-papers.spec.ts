import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";

// 이름과 문장은 모두 지어낸 것이다. 미리보기 문장 은행에는 1-1~1-4, 2-1 단원이 있다.
const visit = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });
const questions = (page: Page) => page.locator("[data-question]").allInnerTexts();

async function makeTest(page: Page, title: string, request: string) {
  await visit(page, "/exam-papers/writing/new");
  await page.getByLabel("시험명").fill(title);
  await page.getByLabel("원장님이 보낸 글을 그대로 붙여넣으세요").fill(request);
  await page.getByRole("button", { name: "표로 정리하기" }).click();
}
async function openSheet(page: Page, name: "시험지" | "채점지") {
  await page.getByRole("link", { name: `${name} 미리보기` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${name} 미리보기` })).toBeVisible();
  await expect(page.getByRole("button", { name: /명 인쇄하기/ })).toBeEnabled();
}
async function downloadPdf(page: Page) {
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF 내려받기" }).click();
  const download = await waiting;
  const pdf = await PDFDocument.load(await readFile(await download.path()));
  return { name: download.suggestedFilename(), pages: pdf.getPageCount() };
}

test("받은 글을 정리해 출제하고, 학생을 더해도 기존 문제는 그대로다", async ({ page }) => {
  await makeTest(
    page,
    "가상 출제 시험",
    "<beginner 1> 2명\n박샘플 1-1.2\n모르는이 SU1-3,4\n\n<BEGINNER1> 2명\n박샘플 1-1,2\n모르는이 SU1-3,4",
  );
  await expect(page.getByText("똑같이 두 번 적힌 반은 한 번만 넣었습니다")).toBeVisible();
  const submit = page.getByRole("button", { name: "2명 출제하기" });
  await expect(submit).toBeDisabled();
  await page
    .getByLabel("모르는이 학생 고르기")
    .selectOption({ label: "명단에 없는 ‘모르는이’ 그대로 쓰기" });
  await expect(submit).toBeDisabled();
  await page.getByLabel("모르는이 범위").fill("1-2,3");
  await submit.click();
  await expect(page.getByText("2명 모두 25문항이고")).toBeVisible();
  const testUrl = page.url();

  await openSheet(page, "시험지");
  const before = await questions(page);
  expect(before).toHaveLength(50);
  // 로고는 장마다 아래에 하나, 학생별 첫 장에는 위에도 하나.
  await expect(page.locator(".exam-logo")).toHaveCount(8);
  await expect(page.locator(".exam-logo-top")).toHaveCount(2);
  // 시험지 화면으로는 영어 정답을 보내지 않는다.
  expect(await page.content()).not.toMatch(/every (morning|day)\./);
  expect(await downloadPdf(page)).toEqual({ name: "가상 출제 시험 시험지.pdf", pages: 6 });

  await visit(page, testUrl.replace(/\?.*/, "/add"));
  await page.getByLabel("원장님이 보낸 글을 그대로 붙여넣으세요").fill("<Starter1>\n김가상 1-1");
  await page.getByRole("button", { name: "표로 정리하기" }).click();
  const pick = page.getByLabel("김가상 학생 고르기");
  if (await pick.count()) await pick.selectOption({ index: 1 });
  await page.getByRole("button", { name: /^1명 / }).click();
  await expect(page.getByText("3명 모두 25문항이고")).toBeVisible();
  await openSheet(page, "시험지");
  const after = await questions(page);
  expect(after).toHaveLength(75);
  expect(after.slice(0, 50)).toEqual(before);
});

test("문항을 바꾸면 시험지와 채점지가 함께 바뀐다", async ({ page }) => {
  await makeTest(page, "가상 교체 시험", "<Beginner1>\n박샘플 1-1,2\n최보기 1-2");
  await page.getByRole("button", { name: "2명 출제하기" }).click();
  await expect(page.getByText("2명 모두 25문항이고")).toBeVisible();
  const testUrl = page.url().replace(/\?.*/, "");
  await visit(page, `${testUrl}/print?sheet=key`);
  const answers = await page.locator(".key-answer").allInnerTexts();
  expect(answers).toHaveLength(50);
  expect(await downloadPdf(page)).toEqual({ name: "가상 교체 시험 채점지.pdf", pages: 1 });

  await visit(page, `${testUrl}/print?sheet=test`);
  const before = await questions(page);
  await page.getByRole("button", { name: "박샘플 3번 문항 바꾸기" }).click();
  await expect(page.getByText("박샘플 3번 문항을 바꿨습니다")).toBeVisible();
  const after = await questions(page);
  expect(after[2]).not.toBe(before[2]);
  expect(after.toSpliced(2, 1)).toEqual(before.toSpliced(2, 1));
  expect(new Set(after.slice(0, 25).map((text) => text.replace(/^\d+\.\s*/, ""))).size).toBe(25);

  await visit(page, `${testUrl}/print?sheet=key`);
  const changed = await page.locator(".key-answer").allInnerTexts();
  expect(changed[2]).not.toBe(answers[2]);
  expect(changed.toSpliced(2, 1)).toEqual(answers.toSpliced(2, 1));
});

test("요청글의 학생들이 명단에서 다른 반이면 명단의 반으로 인쇄한다", async ({ page }) => {
  await makeTest(page, "가상 반 확인 시험", "<Beginner2>\n박샘플 1-1\n최보기 1-2");
  await expect(
    page.getByText("요청글의 Beginner2 학생들이 명단에서는 Beginner1 학생입니다"),
  ).toBeVisible();
  const roster = page.getByRole("button", { name: "명단 반으로" });
  const written = page.getByRole("button", { name: "요청글 그대로" });
  await expect(roster).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { level: 3, name: "Beginner1 2명" })).toBeVisible();
  await written.click();
  await expect(page.getByRole("heading", { level: 3, name: "Beginner2 2명" })).toBeVisible();
  await roster.click();
  await page.getByRole("button", { name: "2명 출제하기" }).click();
  await expect(page.getByText("2명 모두 25문항이고")).toBeVisible();
  await openSheet(page, "채점지");
  const sheet = page.getByRole("group", { name: "채점지 1쪽" });
  await expect(sheet).toContainText("Beginner1");
  await expect(sheet).not.toContainText("Beginner2");
});

test("문장 파일을 확인하고 고친 뒤 저장한다", async ({ page }) => {
  const lines = [
    "Alpha 6-1",
    "그 별은 밝다.",
    "The star is bright.",
    "그 구름은 (when을 뒤에 쓰기) 하얗다.",
    "The cloud is white.",
    "그 토끼들은 좋아한다.",
    "The rabbits like.",
    "그 꽃은 Kim을 위해 필 것이다. (will)",
    "The flower will bloom for Kim.",
    "그 나비는 flower를 본다.",
    "The butterfly sees the flower.",
  ];
  const xml = `<w:document><w:body>${lines.map((line) => `<w:p><w:r><w:t>${line}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`;
  await visit(page, "/exam-papers/writing/sentences/import");
  await page.getByLabel("Alpha 문장 파일").setInputFiles({
    name: "sentences.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: Buffer.from(zipSync({ "word/document.xml": strToU8(xml) })),
  });
  // 확인할 문장부터 보여준다.
  const answer = page.getByLabel("그 토끼들은 좋아한다. 영어 정답");
  await expect(answer).toHaveValue("The rabbits like.");
  await answer.fill("The rabbits like carrots.");
  await page.getByLabel("볼 문장").selectOption("6-1");
  await expect(page.getByRole("checkbox", { name: /그 별은/ })).not.toBeChecked();
  // 문법 힌트나 영어 이름이 있는 문장은 내고, 정답에 쓸 낱말이 보이는 문장은 뺀다.
  await expect(page.getByRole("checkbox", { name: /그 구름은/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /그 꽃은/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /그 나비는/ })).toBeChecked();
  await page.getByRole("button", { name: "5문장 저장하기" }).click();
  await expect(page.getByText("5문장을 문장 은행에 넣었습니다")).toBeVisible();

  await visit(page, "/exam-papers/writing/sentences?unit=6-1");
  await expect(page.getByRole("cell", { name: "The rabbits like carrots." })).toBeVisible();
  await page.getByRole("button", { name: "5번 문장 출제에 넣기" }).click();
  await expect(page.getByRole("button", { name: "5번 문장 출제에서 빼기" })).toBeVisible();
  await page.getByRole("button", { name: "5번 문장 삭제" }).click();
  await page.getByRole("button", { name: "삭제하기" }).click();
  await expect(page.getByRole("cell", { name: "The butterfly sees the flower." })).toHaveCount(0);
});

test("데스크실장은 시험지를 볼 수만 있다", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "preview_role", value: "desk", url: baseURL! }]);
  await visit(page, "/exam-papers/writing/sentences");
  await expect(page.getByText("1-1 단원")).toBeVisible();
  await expect(page.getByRole("button", { name: /고치기|출제에서 빼기|삭제/ })).toHaveCount(0);
  await visit(page, "/exam-papers/writing/new");
  await expect(page.getByLabel("시험명")).toHaveCount(0);
});
