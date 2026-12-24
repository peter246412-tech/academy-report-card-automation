import { safeFontkit } from "./fontkit";
import {
  degrees,
  PDFDocument,
  rgb,
  StandardFonts,
  type Color,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { latinFace, splitRuns, type Face } from "./text";

/**
 * 화면의 종이 미리보기([data-paper])를 그대로 PDF로 옮긴다. 글자는 글자로, 선은 선으로 그려
 * 확대하거나 인쇄해도 또렷하다. 브라우저 안에서만 만들고 어디에도 보내지 않는다.
 */

const PX_TO_PT = 0.75;
const A4_WIDTH = (210 / 25.4) * 96;
/** 그림으로 넣는 글자와 도형의 확대 배율. 종이에서 약 400dpi다. */
const IMAGE_SCALE = 4;
/** 브라우저가 기울임꼴이 없는 글꼴을 기울이는 각도. */
const ITALIC = degrees(14);

const FONT_FILES = {
  regular: new URL(
    "../../../node_modules/pretendard/dist/public/static/alternative/Pretendard-Regular.ttf",
    import.meta.url,
  ),
  bold: new URL(
    "../../../node_modules/pretendard/dist/public/static/alternative/Pretendard-Bold.ttf",
    import.meta.url,
  ),
};
type Weight = keyof typeof FONT_FILES;

let fontFiles: Promise<{ bytes: Record<Weight, ArrayBuffer>; glyphs: Set<number> }> | undefined;

async function readFonts() {
  const read = async (weight: Weight) => {
    const response = await fetch(FONT_FILES[weight]);
    if (!response.ok) throw new Error("font");
    return response.arrayBuffer();
  };
  const [regular, bold] = await Promise.all([read("regular"), read("bold")]);
  const glyphs = new Set(safeFontkit.create(new Uint8Array(regular)).characterSet);
  return { bytes: { regular, bold }, glyphs };
}

export function loadFonts() {
  fontFiles ??= readFonts().catch((error) => {
    // 다시 누르면 새로 받는다.
    fontFiles = undefined;
    throw error;
  });
  return fontFiles;
}

const STANDARD = {
  helvetica: { regular: StandardFonts.Helvetica, bold: StandardFonts.HelveticaBold },
  times: { regular: StandardFonts.TimesRoman, bold: StandardFonts.TimesRomanBold },
};

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return { canvas, context: canvas.getContext("2d", { willReadFrequently: true })! };
}

/** CSS 색을 PDF 색으로. 투명하면 null. */
function colorReader() {
  const { context } = newCanvas(1, 1);
  const known = new Map<string, Color | null>();
  return (css: string) => {
    if (!known.has(css)) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = css;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      known.set(css, a === 0 ? null : rgb(r / 255, g / 255, b / 255));
    }
    return known.get(css)!;
  };
}

/** 글꼴마다 줄 상자 위에서 글자 밑줄까지의 비율. */
function baselineReader() {
  const { context } = newCanvas(1, 1);
  const known = new Map<string, number>();
  return (style: CSSStyleDeclaration) => {
    const font = `${style.fontWeight} 100px ${style.fontFamily}`;
    if (!known.has(font)) {
      context.font = font;
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText("가");
      known.set(font, up / (up + down));
    }
    return known.get(font)!;
  };
}

async function createDocument(title: string) {
  const { bytes, glyphs } = await loadFonts();
  const doc = await PDFDocument.create();
  doc.registerFontkit(safeFontkit);
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setLanguage("ko");

  const fonts = new Map<string, Promise<PDFFont>>();
  const images = new Map<string, Promise<PDFImage>>();
  return {
    doc,
    glyphs,
    font(face: Exclude<Face, "image">, weight: Weight) {
      const key = `${face}-${weight}`;
      if (!fonts.has(key)) {
        fonts.set(
          key,
          face === "pretendard"
            ? doc.embedFont(bytes[weight], { subset: true })
            : doc.embedFont(STANDARD[face][weight]),
        );
      }
      return fonts.get(key)!;
    },
    /** 같은 그림은 파일에 한 번만 넣는다. */
    image(key: string, draw: () => HTMLCanvasElement) {
      if (!images.has(key)) images.set(key, doc.embedPng(draw().toDataURL("image/png")));
      return images.get(key)!;
    },
  };
}
type Output = Awaited<ReturnType<typeof createDocument>>;
type Readers = {
  color: ReturnType<typeof colorReader>;
  baseline: ReturnType<typeof baselineReader>;
};

async function drawPaper(output: Output, readers: Readers, paper: HTMLElement) {
  const content = paper.firstElementChild!.firstElementChild as HTMLElement;
  const origin = content.getBoundingClientRect();
  // B5는 A4 모양을 줄여 보여준다. 자리는 이미 줄어 있고 글자 크기만 줄이면 된다.
  const zoom = origin.width / A4_WIDTH;
  const width = (parseFloat(paper.style.width) / 25.4) * 72;
  const height = (parseFloat(paper.style.height) / 25.4) * 72;
  const page = output.doc.addPage([width, height]);
  const x = (value: number) => (value - origin.left) * PX_TO_PT;
  const y = (value: number) => height - (value - origin.top) * PX_TO_PT;
  const fill = (left: number, top: number, right: number, bottom: number, color: Color) =>
    page.drawRectangle({
      x: x(left),
      y: y(bottom),
      width: (right - left) * PX_TO_PT,
      height: (bottom - top) * PX_TO_PT,
      color,
    });

  async function visit(element: Element) {
    const style = getComputedStyle(element);
    if (style.display === "none" || element.hasAttribute("data-screen-only")) return;
    const box = element.getBoundingClientRect();
    const background = readers.color(style.backgroundColor);
    if (background && box.width > 0 && box.height > 0) {
      fill(box.left, box.top, box.right, box.bottom, background);
    }
    if (element instanceof HTMLImageElement) {
      await drawImage(page, element, box);
      return;
    }
    if (element instanceof SVGSVGElement) {
      await drawSvg(page, element, box);
      return;
    }
    for (const node of element.childNodes) {
      if (node instanceof Element) await visit(node);
      else if (node instanceof Text) await drawText(page, node, style);
    }
    drawBorders(element, style, box);
  }

  function drawBorders(element: Element, style: CSSStyleDeclaration, box: DOMRect) {
    // 선을 함께 쓰는 표에서는 칸의 가장자리가 선의 가운데다.
    const cell = element instanceof HTMLTableCellElement && style.borderCollapse === "collapse";
    if (style.borderCollapse === "collapse" && !cell && element.closest("table")) return;
    for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
      const line = parseFloat(style[`border${side}Width`]) * zoom;
      const color = readers.color(style[`border${side}Color`]);
      if (!line || !color || style[`border${side}Style`] === "none") continue;
      const outside = cell ? line / 2 : 0;
      const inside = line - outside;
      const left = box.left - outside;
      const right = box.right + outside;
      if (side === "Top") fill(left, box.top - outside, right, box.top + inside, color);
      if (side === "Bottom") fill(left, box.bottom - inside, right, box.bottom + outside, color);
      const top = box.top - outside;
      const bottom = box.bottom + outside;
      if (side === "Left") fill(left, top, box.left + inside, bottom, color);
      if (side === "Right") fill(box.right - inside, top, right, bottom, color);
    }
  }

  async function drawText(target: PDFPage, node: Text, style: CSSStyleDeclaration) {
    const color = readers.color(style.color);
    if (!color || !node.data.trim()) return;
    const size = parseFloat(style.fontSize) * zoom;
    const weight: Weight = Number(style.fontWeight) >= 600 ? "bold" : "regular";
    const baseline = readers.baseline(style);
    const range = document.createRange();
    const place = (start: number, end: number) => {
      range.setStart(node, start);
      range.setEnd(node, end);
      return range.getClientRects();
    };

    for (const run of splitRuns(node.data, latinFace(style.fontFamily), (c) =>
      output.glyphs.has(c),
    )) {
      // 낱말 가운데에서 줄이 바뀌면 줄마다 따로 쓴다.
      const pieces: { text: string; box: DOMRect }[] = [];
      const whole = place(run.start, run.end);
      if (whole.length === 1) {
        pieces.push({ text: node.data.slice(run.start, run.end), box: whole[0] });
      } else {
        let index = run.start;
        for (const char of node.data.slice(run.start, run.end)) {
          const box = place(index, (index += char.length))[0];
          if (!box) continue;
          const last = pieces.at(-1);
          if (last && Math.abs(last.box.top - box.top) < 1) {
            last.text += char;
            last.box = new DOMRect(
              last.box.left,
              last.box.top,
              box.right - last.box.left,
              last.box.height,
            );
          } else pieces.push({ text: char, box });
        }
      }

      for (const { text, box } of pieces) {
        const line = box.top + box.height * baseline;
        if (run.face === "image") {
          const image = await output.image(
            ["text", text, style.color, style.fontWeight, style.fontFamily, size, box.width].join(),
            () => {
              const pad = size / 4;
              const { canvas, context } = newCanvas(
                (box.width + pad * 2) * IMAGE_SCALE,
                (box.height + pad * 2) * IMAGE_SCALE,
              );
              context.scale(IMAGE_SCALE, IMAGE_SCALE);
              context.font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
              context.fillStyle = style.color;
              context.fillText(text, pad, pad + box.height * baseline);
              return canvas;
            },
          );
          const pad = size / 4;
          target.drawImage(image, {
            x: x(box.left - pad),
            y: y(box.top - pad) - (image.height / IMAGE_SCALE) * PX_TO_PT,
            width: (image.width / IMAGE_SCALE) * PX_TO_PT,
            height: (image.height / IMAGE_SCALE) * PX_TO_PT,
          });
          continue;
        }
        target.drawText(text, {
          x: x(box.left),
          y: y(line),
          size: size * PX_TO_PT,
          font: await output.font(run.face, weight),
          color,
          ...(style.fontStyle === "italic" && { ySkew: ITALIC }),
        });
      }
    }
  }

  async function drawImage(target: PDFPage, element: HTMLImageElement, box: DOMRect) {
    await element.decode();
    const { naturalWidth, naturalHeight } = element;
    if (!naturalWidth || !naturalHeight) return;
    const image = await output.image(element.src, () => {
      const { canvas, context } = newCanvas(naturalWidth, naturalHeight);
      context.drawImage(element, 0, 0);
      return canvas;
    });
    // object-fit: contain
    const scale = Math.min(box.width / naturalWidth, box.height / naturalHeight);
    const drawn = { width: naturalWidth * scale, height: naturalHeight * scale };
    target.drawImage(image, {
      x: x(box.left + (box.width - drawn.width) / 2),
      y: y(box.bottom - (box.height - drawn.height) / 2),
      width: drawn.width * PX_TO_PT,
      height: drawn.height * PX_TO_PT,
    });
  }

  async function drawSvg(target: PDFPage, element: SVGSVGElement, box: DOMRect) {
    const source = new XMLSerializer().serializeToString(element);
    const picture = new Image();
    picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    await picture.decode();
    const image = await output.image(source, () => {
      const { canvas, context } = newCanvas(box.width * IMAGE_SCALE, box.height * IMAGE_SCALE);
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      return canvas;
    });
    target.drawImage(image, {
      x: x(box.left),
      y: y(box.bottom),
      width: box.width * PX_TO_PT,
      height: box.height * PX_TO_PT,
    });
  }

  await visit(content);
}

/** 종이 여러 장을 PDF 하나로 만든다. */
export async function papersToPdf(papers: HTMLElement[], title: string): Promise<Uint8Array> {
  await document.fonts.ready;
  const output = await createDocument(title);
  const readers = { color: colorReader(), baseline: baselineReader() };
  for (const paper of papers) await drawPaper(output, readers, paper);
  return output.doc.save();
}
