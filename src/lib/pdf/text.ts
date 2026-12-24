/** PDF에 어떤 글꼴로 쓸지. "image"는 가진 글꼴로 쓸 수 없어 그림으로 넣는 글자다. */
export type Face = "helvetica" | "times" | "pretendard" | "image";
export type Run = { start: number; end: number; face: Face };

const WINDOWS_PUNCTUATION = "–—‘’“”•…€™";

/** PDF 기본 글꼴(Helvetica, Times)에 있는 글자인지. */
function isLatin(char: string): boolean {
  const code = char.codePointAt(0)!;
  return (
    (code >= 0x20 && code <= 0x7e) ||
    (code >= 0xa1 && code <= 0xff && code !== 0xad) ||
    WINDOWS_PUNCTUATION.includes(char)
  );
}

/** 화면의 글꼴 목록에서 영문에 쓰인 글꼴. */
export function latinFace(fontFamily: string): Face {
  const first = fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase();
  if (first === "arial" || first === "helvetica") return "helvetica";
  if (first === "times new roman" || first === "times") return "times";
  return "pretendard";
}

/**
 * 띄어쓰기로 나눈 낱말을 글꼴이 바뀌는 곳에서 다시 나눈다. 낱말마다 화면의 자리에 놓으므로
 * 글꼴 폭이 조금 달라도 줄이 밀리지 않는다.
 */
export function splitRuns(text: string, latin: Face, hasGlyph: (code: number) => boolean): Run[] {
  const runs: Run[] = [];
  let joined = false;
  let index = 0;
  for (const char of text) {
    const start = index;
    index += char.length;
    if (/\s/.test(char)) {
      joined = false;
      continue;
    }
    const code = char.codePointAt(0)!;
    // 명조체 제목의 한글은 고딕으로 바꾸지 않고 화면 모양 그대로 그림으로 넣는다.
    const face: Face =
      latin !== "pretendard" && isLatin(char)
        ? latin
        : latin !== "times" && hasGlyph(code) && !(code >= 0x1100 && code <= 0x11ff)
          ? "pretendard"
          : "image";
    const last = runs.at(-1);
    if (joined && last?.face === face) last.end = index;
    else runs.push({ start, end: index, face });
    joined = true;
  }
  return runs;
}

/** 같은 이름이 있으면 뒤에 번호를 붙인다. 파일 이름에 쓸 수 없는 글자는 바꾼다. */
export function uniqueFileNames(names: string[], extension: string): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const base = name.normalize("NFC").replace(/[\\/:*?"<>|]/g, "-");
    let file = `${base}.${extension}`;
    for (let count = 2; used.has(file); count += 1) file = `${base} (${count}).${extension}`;
    used.add(file);
    return file;
  });
}
