import type { PDFPageProxy } from "pdfjs-dist";
import { firstInkRow, openForHeader, overlapsHeader, type HeaderOptions } from "./header";
import { openPdf, ReadError } from "./open";

// 공식 시험지를 이 컴퓨터의 브라우저 안에서 열고 머리글을 얹는다. 올린 원본은 바뀌지 않는다.

export type MeasuredPage = { width: number; height: number; inkTop: number };

/** 인쇄해도 또렷한 해상도. */
const PRINT_DPI = 240;
const MEASURE_WIDTH = 500;

async function draw(page: PDFPageProxy, scale: number, print = false) {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const context = canvas.getContext("2d", { willReadFrequently: !print })!;
  await page.render({
    canvas,
    canvasContext: context,
    viewport,
    intent: print ? "print" : "display",
  }).promise;
  return { canvas, context };
}

/** 쪽마다 크기와, 위에서 첫 글자나 그림이 나오는 자리를 잰다. */
export async function measureOfficial(original: Uint8Array): Promise<MeasuredPage[]> {
  // 여는 동안 내용이 다른 곳으로 옮겨 가므로 복사본을 준다.
  const pdf = await openPdf(original.slice());
  try {
    const pages: MeasuredPage[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const { canvas, context } = await draw(page, MEASURE_WIDTH / width);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      pages.push({
        width,
        height,
        inkTop: firstInkRow(data, canvas.width, canvas.height) / canvas.height,
      });
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
    return pages;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** 머리글이 원본과 겹치는 쪽 번호. */
export const overlapping = (pages: readonly MeasuredPage[], shrink: boolean) =>
  pages.flatMap((page, index) => (overlapsHeader(page, shrink) ? [index + 1] : []));

const LOCKED =
  "편집이 잠긴 PDF라 머리글을 넣을 수 없습니다. 파일을 열어 인쇄 창에서 ‘PDF로 저장’한 뒤 그 파일을 올려 주세요.";

/** 올리기 전에 열 수 있는 파일인지 확인하고 위 여백을 잰다. */
export async function checkOfficial(file: File): Promise<MeasuredPage[]> {
  const original = new Uint8Array(await file.arrayBuffer());
  const pages = await measureOfficial(original);
  const doc = await openForHeader(original).catch(() => {
    throw new ReadError(
      "PDF에 머리글을 넣을 수 없습니다. 파일을 열어 인쇄 창에서 ‘PDF로 저장’한 뒤 그 파일을 올려 주세요.",
    );
  });
  if (!doc) throw new ReadError(LOCKED);
  return pages;
}

/** 로고는 PNG가 아닐 수도 있어 다시 그려서 넣는다. */
async function logoPng(source: string): Promise<string> {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  return canvas.toDataURL("image/png");
}

export async function makeOfficial(
  original: Uint8Array,
  options: HeaderOptions,
  logo: string,
): Promise<Uint8Array> {
  const [{ addHeader }, { loadFonts }] = await Promise.all([
    import("./header"),
    import("./paper-pdf"),
  ]);
  const [{ bytes }, png] = await Promise.all([loadFonts(), logoPng(logo)]);
  return addHeader(original, options, { regular: bytes.regular, logo: png });
}

export type PageImage = { url: string; landscape: boolean };

/** 미리보기와 인쇄에 쓸 그림. 다 쓰면 URL.revokeObjectURL로 지운다. */
export async function drawPages(pdfBytes: Uint8Array): Promise<PageImage[]> {
  const pdf = await openPdf(pdfBytes.slice());
  try {
    const images: PageImage[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const { canvas } = await draw(page, PRINT_DPI / 72, true);
      const landscape = canvas.width > canvas.height;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      canvas.width = canvas.height = 0;
      page.cleanup();
      if (!blob) throw new Error("canvas");
      images.push({ url: URL.createObjectURL(blob), landscape });
    }
    return images;
  } finally {
    await pdf.loadingTask.destroy();
  }
}
