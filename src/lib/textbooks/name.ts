/** 파일 이름에서 교재 이름을 짐작한다. 날짜와 '교사용' 같은 표시는 뺀다. */
export function nameFromFile(fileName: string): string {
  return fileName
    .normalize("NFC")
    .replace(/\.[^.]+$/, "")
    .replace(/[_\s]+/g, " ")
    .replace(/(^| )\d{6,8}(?= |$)/g, " ")
    .replace(/\(\d+\)|교사용|학생용|정답지?|최종본?/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

const key = (text: string) => text.replace(/\s+/g, "").toLowerCase();

/** 교재 이름에 이름이 들어 있는 양식. 여럿이면 가장 자세한 이름을 고른다. */
export function matchTemplate<T extends { name: string }>(
  bookName: string,
  templates: readonly T[],
): T | undefined {
  return templates
    .filter((item) => key(bookName).includes(key(item.name)))
    .sort((a, b) => b.name.length - a.name.length)[0];
}
