// 브라우저에서 교재 PDF와 사진의 글자를 읽는 데 쓰는 파일을 public/vendor로 옮긴다.
// npm run dev와 npm run build 앞에서 저절로 실행된다. 결과는 커밋하지 않는다.
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const target = path.join(root, "public", "vendor");

const FILES = {
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs": "pdfjs/pdf.worker.min.mjs",
  "pdfjs-dist/cmaps": "pdfjs/cmaps",
  "pdfjs-dist/standard_fonts": "pdfjs/standard_fonts",
  "pdfjs-dist/wasm": "pdfjs/wasm",
  "pdfjs-dist/iccs": "pdfjs/iccs",
  "tesseract.js/dist/worker.min.js": "tesseract/worker.min.js",
  // 브라우저가 지원하는 것 하나를 골라 읽는다.
  "tesseract.js-core/tesseract-core-lstm.wasm.js": "tesseract/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js":
    "tesseract/tesseract-core-simd-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js":
    "tesseract/tesseract-core-relaxedsimd-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz": "tesseract/eng.traineddata.gz",
};

await rm(target, { recursive: true, force: true });
for (const [from, to] of Object.entries(FILES)) {
  const file = path.join(target, to);
  await mkdir(path.dirname(file), { recursive: true });
  await cp(path.join(root, "node_modules", from), file, { recursive: true });
}
