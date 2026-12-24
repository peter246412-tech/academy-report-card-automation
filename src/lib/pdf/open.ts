/** message를 그대로 화면에 보여준다. */
export class ReadError extends Error {}

/** PDF를 이 컴퓨터의 브라우저 안에서 연다. 다 쓰면 loadingTask.destroy()로 닫는다. */
export async function openPdf(data: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
  const loading = pdfjs.getDocument({
    data,
    cMapUrl: "/vendor/pdfjs/cmaps/",
    standardFontDataUrl: "/vendor/pdfjs/standard_fonts/",
    wasmUrl: "/vendor/pdfjs/wasm/",
    iccUrl: "/vendor/pdfjs/iccs/",
  });
  return loading.promise.catch((error: Error) => {
    throw new ReadError(
      error.name === "PasswordException"
        ? "비밀번호가 걸린 PDF입니다. 비밀번호를 풀어서 다시 저장한 뒤 올려 주세요."
        : "PDF를 열지 못했습니다. 파일이 깨지지 않았는지 확인하고 다시 골라 주세요.",
    );
  });
}
