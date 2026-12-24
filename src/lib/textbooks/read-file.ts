import type { Worker } from "tesseract.js";
import { readDocx } from "@/lib/writing/docx";
import { findUnits, splitText, type BodyPage } from "./body";
import { cleanOcr, needsOcr } from "./ocr-text";

// 교재 파일과 사진에서 글자를 읽는다. 모두 이 컴퓨터의 브라우저 안에서 하고 밖으로 보내지 않는다.
// 읽는 데 쓰는 파일은 scripts/copy-assets.mjs가 public/vendor에 둔다.

/** message를 그대로 화면에 보여준다. */
export class ReadError extends Error {}

export type Progress = (done: number, total: number) => void;

/** Storage 보관함의 한도와 같다. */
const MAX_FILE_MB = 50;
// 작은 글씨까지 읽히면서 너무 느리지 않은 폭.
const OCR_WIDTH = 2400;

export const isPdf = (file: File) => /\.pdf$/i.test(file.name);

export async function readBookFile(file: File, onProgress: Progress): Promise<BodyPage[]> {
  if (/\.hwpx?$/i.test(file.name))
    throw new ReadError("한글(HWP) 파일은 바로 읽을 수 없습니다. PDF로 저장해서 올려 주세요.");
  if (/\.doc$/i.test(file.name))
    throw new ReadError("예전 Word 파일입니다. Word에서 .docx나 PDF로 저장해서 올려 주세요.");
  if (file.size > MAX_FILE_MB * 1024 * 1024)
    throw new ReadError(
      `파일이 ${MAX_FILE_MB}MB보다 큽니다. 용량을 줄이거나 권을 나눠서 올려 주세요.`,
    );
  const pages = isPdf(file) ? await readPdf(file, onProgress) : await readWord(file);
  if (!pages.some((page) => page.text.trim()))
    throw new ReadError(
      "파일에서 글자를 찾지 못했습니다. 다른 파일을 고르거나 글을 붙여넣어 주세요.",
    );
  return pages;
}

async function readWord(file: File): Promise<BodyPage[]> {
  if (!/\.docx$/i.test(file.name))
    throw new ReadError("PDF나 Word(.docx) 파일만 올릴 수 있습니다. 파일을 다시 골라 주세요.");
  const lines = await readDocx(await file.arrayBuffer()).catch(() => {
    throw new ReadError("Word 파일을 열지 못했습니다. PDF로 저장해서 올려 주세요.");
  });
  return splitText(lines.map((line) => line.text).join("\n"));
}

async function readPdf(file: File, onProgress: Progress): Promise<BodyPage[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
  const loading = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: "/vendor/pdfjs/cmaps/",
    standardFontDataUrl: "/vendor/pdfjs/standard_fonts/",
    wasmUrl: "/vendor/pdfjs/wasm/",
    iccUrl: "/vendor/pdfjs/iccs/",
  });
  const pdf = await loading.promise.catch((error: Error) => {
    throw new ReadError(
      error.name === "PasswordException"
        ? "비밀번호가 걸린 PDF입니다. 비밀번호를 풀어서 다시 저장한 뒤 올려 주세요."
        : "PDF를 열지 못했습니다. 파일이 깨지지 않았는지 확인하고 다시 골라 주세요.",
    );
  });
  try {
    const texts: string[] = [];
    const scanned: number[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const { items } = await (await pdf.getPage(number)).getTextContent();
      const layer = items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
        .join("")
        .trim();
      texts.push(layer);
      if (needsOcr(layer)) scanned.push(number);
    }
    let done = pdf.numPages - scanned.length;
    onProgress(done, pdf.numPages);
    await withReaders(scanned, async (reader, number) => {
      const page = await pdf.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: OCR_WIDTH / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      // 그림 위에 얹은 글자(교사용 해석)는 따로 얻었으므로 그리지 않는다. 영어를 가리지 않게 된다.
      if (texts[number - 1]) context.fillText = context.strokeText = () => {};
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const read = await recognize(reader, canvas);
      texts[number - 1] = [read, texts[number - 1]].filter(Boolean).join("\n\n");
      page.cleanup();
      done += 1;
      onProgress(done, pdf.numPages);
    });
    return findUnits(texts);
  } finally {
    await loading.destroy();
  }
}

/** 고른 순서대로 이어 붙인 글. 확인한 뒤 저장한다. */
export async function readPhotos(files: readonly File[], onProgress: Progress): Promise<string> {
  const texts: string[] = [];
  let done = 0;
  onProgress(done, files.length);
  await withReaders(
    files.map((_, index) => index),
    async (reader, index) => {
      const photo = await createImageBitmap(files[index]).catch(() => {
        throw new ReadError(
          `${files[index].name} 사진을 열지 못했습니다. JPG나 PNG로 저장해서 다시 골라 주세요.`,
        );
      });
      const scale = Math.min(1, OCR_WIDTH / photo.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(photo.width * scale);
      canvas.height = Math.round(photo.height * scale);
      canvas.getContext("2d")!.drawImage(photo, 0, 0, canvas.width, canvas.height);
      photo.close();
      texts[index] = await recognize(reader, canvas);
      done += 1;
      onProgress(done, files.length);
    },
  );
  return texts.filter(Boolean).join("\n\n");
}

async function recognize(reader: Worker, canvas: HTMLCanvasElement): Promise<string> {
  const { width, height } = canvas;
  const { data } = await reader.recognize(canvas, {}, { text: false, blocks: true });
  // 다 쓴 그림의 메모리를 바로 돌려준다.
  canvas.width = canvas.height = 0;
  const lines = (data.blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) => paragraph.lines),
  );
  return cleanOcr(
    lines.map(({ bbox, words }) => ({
      height: bbox.y1 - bbox.y0,
      words: words.map((word) => ({
        text: word.text,
        confidence: word.confidence,
        x0: word.bbox.x0,
        x1: word.bbox.x1,
      })),
    })),
    width,
    height,
  );
}

/** 글자 읽기를 여러 개 켜서 나눠 맡긴다. 하나라도 실패하면 모두 멈춘다. */
async function withReaders<T>(
  items: readonly T[],
  work: (reader: Worker, item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  const { createWorker } = await import("tesseract.js");
  const size = Math.min(items.length, 4, Math.max(1, (navigator.hardwareConcurrency ?? 2) - 1));
  const readers = await Promise.all(
    Array.from({ length: size }, () =>
      createWorker("eng", 1, {
        workerPath: "/vendor/tesseract/worker.min.js",
        corePath: "/vendor/tesseract",
        langPath: "/vendor/tesseract",
        cacheMethod: "none",
        workerBlobURL: false,
      }),
    ),
  );
  const queue = [...items];
  try {
    await Promise.all(
      readers.map(async (reader) => {
        for (let item = queue.shift(); item !== undefined; item = queue.shift())
          await work(reader, item);
      }),
    );
  } finally {
    queue.length = 0;
    await Promise.all(readers.map((reader) => reader.terminate()));
  }
}
