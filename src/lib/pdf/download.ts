import { uniqueFileNames } from "./text";

export type PdfFile = {
  /** 확장자를 뺀 파일 이름. */
  name: string;
  /** 화면의 종이. 이미 만든 PDF가 있으면 그 내용이다. */
  papers: HTMLElement[] | Uint8Array;
};

function saveFile(bytes: Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // 저장이 시작되기 전에 지우면 받지 못하는 브라우저가 있다.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** PDF가 하나면 그대로, 여럿이면 zip 하나로 내려받는다. */
export async function downloadPdfs(
  files: PdfFile[],
  zipName: string,
  onProgress: (done: number) => void,
) {
  const names = uniqueFileNames(
    files.map((file) => file.name),
    "pdf",
  );
  const made: Record<string, Uint8Array> = {};
  for (const [index, file] of files.entries()) {
    onProgress(index);
    // 진행 상황이 화면에 보이게 잠깐 넘겨준다.
    await new Promise((resolve) => setTimeout(resolve));
    made[names[index]] =
      file.papers instanceof Uint8Array
        ? file.papers
        : await (await import("./paper-pdf")).papersToPdf(file.papers, file.name);
  }
  if (files.length === 1) {
    saveFile(made[names[0]], names[0], "application/pdf");
    return;
  }
  const { zipSync } = await import("fflate");
  const [zip] = uniqueFileNames([zipName], "zip");
  // PDF는 이미 압축되어 있어 묶기만 한다.
  saveFile(zipSync(made, { level: 0 }), zip, "application/zip");
}
