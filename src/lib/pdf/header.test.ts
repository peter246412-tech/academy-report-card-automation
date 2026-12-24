import { readFile } from "node:fs/promises";
import {
  degrees,
  PDFDocument,
  PDFName,
  pushGraphicsState,
  scale as scaleBy,
  StandardFonts,
} from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  addHeader,
  firstInkRow,
  HEADER_HEIGHT,
  openForHeader,
  overlapsHeader,
  placePage,
  type HeaderAssets,
} from "./header";

const A4 = { width: 595.28, height: 841.89 };
const FONT = "node_modules/pretendard/dist/public/static/alternative/Pretendard";
let assets: HeaderAssets;
beforeAll(async () => {
  const [regular, bold, logo] = await Promise.all([
    readFile(`${FONT}-Regular.ttf`),
    readFile(`${FONT}-Bold.ttf`),
    readFile("public/report-logo.png"),
  ]);
  assets = { regular, bold, logo };
});

// 지어낸 문제다.
const TEXTS = ["1. What does the owl carry?", "Sample Publisher (c) 2026"];
type Make = { size?: [number, number]; turn?: number; crop?: [number, number, number, number] };

async function makePaper(pages: Make[], messy = false) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const { size, turn = 0, crop } of pages) {
    const page = doc.addPage(size ?? [A4.width, A4.height]);
    // 끝에서 되돌리지 않는 설정이 남은 파일도 있다.
    if (messy) page.pushOperators(pushGraphicsState(), scaleBy(0.5, 0.5));
    TEXTS.forEach((text, index) =>
      page.drawText(text, { x: 150, y: 400 - index * 100, size: 12, font }),
    );
    page.setRotation(degrees(turn));
    if (crop) page.setCropBox(...crop);
  }
  return doc.save();
}

/** 쪽마다 보이는 크기와, 눈에 보이는 방향으로 왼쪽 위에서 잰 글자의 자리. */
async function read(bytes: Uint8Array) {
  const pdf = await getDocument({ data: bytes.slice(), useSystemFonts: true, verbosity: 0 })
    .promise;
  const pages = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: 1 });
    const { items } = await page.getTextContent();
    const texts = items.flatMap((item) => {
      if (!("str" in item) || !item.str.trim()) return [];
      const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
      return [{ text: item.str, x, y }];
    });
    pages.push({ width: viewport.width, height: viewport.height, texts });
  }
  return pages;
}
const OPTIONS = { schoolName: "가상학원", nameFields: "first", shrink: false } as const;
const find = (page: Awaited<ReturnType<typeof read>>[number], text: string) =>
  page.texts.find((item) => item.text === text)!;

describe("머리글 얹기", () => {
  it("원본의 글자는 그 자리에 그대로 있고, 이름 칸은 첫 장에만 넣는다", async () => {
    const original = await makePaper([{}, {}]);
    const before = await read(original);
    const after = await read(await addHeader(original, OPTIONS, assets));
    after.forEach((page, index) => {
      expect(page.texts.map((item) => item.text)).toEqual([
        ...TEXTS,
        "가상학원",
        ...(index === 0 ? ["점수", "날짜", "이름"] : []),
      ]);
      for (const text of TEXTS) {
        expect(find(page, text).x).toBeCloseTo(find(before[index], text).x, 1);
        expect(find(page, text).y).toBeCloseTo(find(before[index], text).y, 1);
      }
      expect(find(page, "가상학원").y).toBeLessThan(HEADER_HEIGHT);
    });
  });

  it.each([
    ["all", 2],
    ["none", 0],
  ] as const)("이름 칸 %s", async (nameFields, count) => {
    const bytes = await addHeader(await makePaper([{}, {}]), { ...OPTIONS, nameFields }, assets);
    const pages = await read(bytes);
    expect(pages.filter((page) => find(page, "이름"))).toHaveLength(count);
  });

  it.each([
    ["돌아간 쪽 90", { turn: 90 }],
    ["돌아간 쪽 180", { turn: 180 }],
    ["돌아간 쪽 270", { turn: -90 }],
    ["B4", { size: [728.5, 1031.8] }],
    ["잘린 쪽", { size: [700, 900], crop: [40, 60, 600, 800] }],
    ["돌아가고 잘린 쪽", { size: [700, 900], crop: [40, 60, 600, 800], turn: 90 }],
  ] satisfies [string, Make][])("%s도 바로 보이고 줄이면 머리글 아래에 놓인다", async (_, make) => {
    const original = await makePaper([make]);
    const [before] = await read(original);
    for (const shrink of [false, true]) {
      const [after] = await read(await addHeader(original, { ...OPTIONS, shrink }, assets));
      const { sheet, scale, x, y } = placePage(before, shrink);
      expect(after.width).toBeCloseTo(sheet.width, 1);
      expect(after.height).toBeCloseTo(sheet.height, 1);
      for (const text of TEXTS) {
        const from = find(before, text);
        const to = find(after, text);
        expect(to.x).toBeCloseTo(from.x * scale + x, 0);
        expect(to.y).toBeCloseTo(sheet.height - y - (before.height - from.y) * scale, 0);
      }
      const name = find(after, "가상학원");
      expect(name.x).toBeLessThan(200);
      expect(name.y).toBeLessThan(HEADER_HEIGHT);
      if (shrink) expect(sheet.height - y - before.height * scale).toBeCloseTo(HEADER_HEIGHT, 5);
    }
  });

  it("원본에 남은 설정이 머리글에 섞이지 않고, 빈 쪽도 된다", async () => {
    const [page] = await read(await addHeader(await makePaper([{}], true), OPTIONS, assets));
    expect(find(page, "가상학원").y).toBeLessThan(HEADER_HEIGHT);
    expect(find(page, "가상학원").x).toBeGreaterThan(100);

    const blank = await PDFDocument.create();
    blank.addPage();
    const [only] = await read(await addHeader(await blank.save(), OPTIONS, assets));
    expect(find(only, "가상학원")).toBeDefined();
  });

  it("쪽에 붙은 메모와 링크도 함께 옮긴다", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([A4.width, A4.height]);
    page.drawText("x");
    page.node.set(
      PDFName.of("Annots"),
      doc.context.obj([{ Type: "Annot", Subtype: "Link", Rect: [100, 100, 200, 150] }]),
    );
    const bytes = await addHeader(await doc.save(), { ...OPTIONS, shrink: true }, assets);
    const pdf = await getDocument({ data: bytes, verbosity: 0 }).promise;
    const [link] = await (await pdf.getPage(1)).getAnnotations();
    const { scale, x } = placePage(A4, true);
    expect(link.rect[0]).toBeCloseTo(100 * scale + x, 0);
    expect(link.rect[2] - link.rect[0]).toBeCloseTo(100 * scale, 0);
  });

  it("편집이 잠긴 파일은 열지 않는다", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.context.trailerInfo.Encrypt = doc.context.obj({ Filter: "Standard" });
    expect(await openForHeader(await doc.save())).toBeNull();
  });
});

describe("위 여백", () => {
  it("첫 글자가 머리글 높이 안에 있으면 겹친다", () => {
    const top = HEADER_HEIGHT / A4.height;
    expect(overlapsHeader({ ...A4, inkTop: top - 0.01 }, false)).toBe(true);
    expect(overlapsHeader({ ...A4, inkTop: top + 0.01 }, false)).toBe(false);
    expect(overlapsHeader({ ...A4, inkTop: 0 }, true)).toBe(false);
  });

  it("무언가 그려진 첫 줄을 찾는다", () => {
    const image = new Uint8ClampedArray(4 * 5 * 4).fill(255);
    expect(firstInkRow(image, 4, 5)).toBe(5);
    image[(4 * 3 + 2) * 4 + 1] = 100;
    expect(firstInkRow(image, 4, 5)).toBe(3);
  });
});
