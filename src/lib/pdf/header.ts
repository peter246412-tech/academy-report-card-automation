import {
  concatTransformationMatrix,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import type { NameFields } from "@/lib/textbooks/papers";
import { safeFontkit } from "./fontkit";

/**
 * 공식 시험지의 쪽마다 월드프렙 머리글을 얹는다. 원본의 글자, 그림, 출판사 표시는 바꾸지 않고
 * A4에 맞춰 놓기만 한다.
 */

const mm = (value: number) => (value / 25.4) * 72;
const SHORT = mm(210);
const LONG = mm(297);
/** 머리글이 차지하는 높이. 원본의 글자가 이 아래에서 시작해야 겹치지 않는다. */
export const HEADER_HEIGHT = 58;

export type HeaderOptions = {
  schoolName: string;
  nameFields: NameFields;
  /** 원본을 조금 줄여 머리글 자리를 만든다. */
  shrink: boolean;
};
export type HeaderAssets = {
  regular: Uint8Array | ArrayBuffer;
  bold: Uint8Array | ArrayBuffer;
  /** PNG */
  logo: Uint8Array | ArrayBuffer | string;
};
type Size = { width: number; height: number };

/** 원본 한 쪽을 A4에 놓을 자리. 눈에 보이는 방향 기준이고 왼쪽 아래가 0이다. */
export function placePage({ width, height }: Size, shrink: boolean) {
  const sheet = width > height ? { width: LONG, height: SHORT } : { width: SHORT, height: LONG };
  const room = sheet.height - (shrink ? HEADER_HEIGHT : 0);
  const scale = Math.min(sheet.width / width, room / height);
  return {
    sheet,
    scale,
    x: (sheet.width - width * scale) / 2,
    // 줄이면 머리글 바로 아래에 붙이고, 아니면 가운데에 둔다.
    y: shrink ? room - height * scale : (room - height * scale) / 2,
  };
}

/** inkTop은 원본 높이에서 첫 글자나 그림이 나오는 자리의 비율(0~1)이다. */
export function overlapsHeader(page: Size & { inkTop: number }, shrink: boolean): boolean {
  const { sheet, scale, y } = placePage(page, shrink);
  return sheet.height - (y + page.height * scale * (1 - page.inkTop)) < HEADER_HEIGHT;
}

/** 비밀번호나 편집 잠금이 걸린 파일이면 null. */
export async function openForHeader(original: Uint8Array): Promise<PDFDocument | null> {
  const doc = await PDFDocument.load(original, { updateMetadata: false, ignoreEncryption: true });
  return doc.isEncrypted ? null : doc;
}

export async function addHeader(
  original: Uint8Array,
  options: HeaderOptions,
  assets: HeaderAssets,
): Promise<Uint8Array> {
  const doc = await openForHeader(original);
  if (!doc) throw new Error("encrypted");
  doc.registerFontkit(safeFontkit);
  const regular = await doc.embedFont(assets.regular, { subset: true });
  const bold = await doc.embedFont(assets.bold, { subset: true });
  const logo = await doc.embedPng(assets.logo);
  for (const [index, page] of doc.getPages().entries()) {
    const toPage = await fitToSheet(doc, page, options.shrink);
    const fields = options.nameFields === "all" || (options.nameFields === "first" && index === 0);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...toPage.matrix));
    drawHeader(page, toPage.sheet, { schoolName: options.schoolName, fields, regular, bold, logo });
    page.pushOperators(popGraphicsState());
  }
  return doc.save();
}

type Matrix = [number, number, number, number, number, number];

/** 눈에 보이는 자리를 돌려서 저장된 쪽의 좌표로 바꾼다. width와 height는 저장된 쪽의 크기다. */
function rotated(turn: number, { width, height }: Size): Matrix {
  if (turn === 90) return [0, 1, -1, 0, width, 0];
  if (turn === 180) return [-1, 0, 0, -1, width, height];
  if (turn === 270) return [0, -1, 1, 0, 0, height];
  return [1, 0, 0, 1, 0, 0];
}

async function fitToSheet(doc: PDFDocument, page: PDFPage, shrink: boolean) {
  const box = page.getCropBox();
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = turn === 90 || turn === 270;
  const flip = ({ width, height }: Size): Size =>
    sideways ? { width: height, height: width } : { width, height };
  const place = placePage(flip(box), shrink);
  const paper = flip(place.sheet);
  const before = rotated(turn, box);
  const matrix = rotated(turn, paper);
  // 원본의 점 p는 p × scale + (dx, dy)로 옮겨 간다.
  const { scale } = place;
  const dx = matrix[0] * place.x + matrix[2] * place.y + matrix[4] - before[4] * scale;
  const dy = matrix[1] * place.x + matrix[3] * place.y + matrix[5] - before[5] * scale;

  const { node } = page;
  if (node.normalizedEntries().Contents?.size()) {
    // 원본 한 쪽을 통째로 묶어, 원본에 남은 설정이 머리글에 섞이지 않게 한다.
    const whole = await doc.embedPage(page, {
      left: box.x,
      bottom: box.y,
      right: box.x + box.width,
      top: box.y + box.height,
    });
    await whole.embed();
    node.set(PDFName.of("Contents"), doc.context.obj([]));
    node.set(PDFName.of("Resources"), doc.context.obj({ Font: {}, XObject: {}, ExtGState: {} }));
    page.drawPage(whole, { x: dx, y: dy, xScale: scale, yScale: scale });
  }
  const annotations = node.Annots();
  for (let index = 0; index < (annotations?.size() ?? 0); index += 1) {
    const annotation = annotations!.lookupMaybe(index, PDFDict);
    const at = annotation?.lookupMaybe(PDFName.of("Rect"), PDFArray)?.asRectangle();
    if (!annotation || !at) continue;
    const x = (at.x - box.x) * scale + dx;
    const y = (at.y - box.y) * scale + dy;
    annotation.set(
      PDFName.of("Rect"),
      doc.context.obj([x, y, x + at.width * scale, y + at.height * scale]),
    );
  }
  page.setMediaBox(0, 0, paper.width, paper.height);
  page.setCropBox(0, 0, paper.width, paper.height);
  for (const name of ["BleedBox", "TrimBox", "ArtBox"]) node.delete(PDFName.of(name));
  return { sheet: place.sheet, matrix };
}

const INK = rgb(0.1, 0.14, 0.24);
const LINE = rgb(0.35, 0.35, 0.35);
const GOLD = rgb(0.72, 0.58, 0.28);
const SIDE = 34;
const FIELDS = [
  ["이름", 74],
  ["날짜", 58],
  ["점수", 48],
] as const;

function drawHeader(
  page: PDFPage,
  sheet: Size,
  {
    schoolName,
    fields,
    regular,
    bold,
    logo,
  }: { schoolName: string; fields: boolean; regular: PDFFont; bold: PDFFont; logo: PDFImage },
) {
  const line = sheet.height - 50;
  const base = line + 11;
  const drawn = logo.scaleToFit(112, 28);
  page.drawImage(logo, { ...drawn, x: SIDE, y: line + 21 - drawn.height / 2 });
  page.drawText(schoolName, {
    x: SIDE + drawn.width + 10,
    y: base,
    size: 9.5,
    font: bold,
    color: INK,
  });
  page.drawRectangle({ x: SIDE, y: line, width: sheet.width - SIDE * 2, height: 1, color: GOLD });
  if (!fields) return;
  let right = sheet.width - SIDE;
  for (const [label, width] of [...FIELDS].reverse()) {
    page.drawRectangle({ x: right - width, y: base - 3, width, height: 0.6, color: LINE });
    const labelWidth = regular.widthOfTextAtSize(label, 9.5);
    page.drawText(label, {
      x: right - width - labelWidth - 5,
      y: base,
      size: 9.5,
      font: regular,
      color: INK,
    });
    right -= width + labelWidth + 15;
  }
}

/** 흰 종이에서 처음으로 무언가 그려진 줄. 빈 종이면 height다. data는 RGBA다. */
export function firstInkRow(data: Uint8ClampedArray, width: number, height: number): number {
  for (let index = 0; index < width * height * 4; index += 4) {
    if (Math.min(data[index], data[index + 1], data[index + 2]) < 235)
      return Math.floor(index / 4 / width);
  }
  return height;
}
