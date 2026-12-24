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

/** DB의 textbooks.name_key와 같다. */
const key = (text: string) => text.replace(/[\s-]+/g, "").toLowerCase();

/** 이미 있는 교재나 앞에 적은 이름과 같은지. 띄어쓰기, 붙임표, 대소문자는 구별하지 않는다. */
export function repeatedNames(names: readonly string[], existing: readonly string[]): boolean[] {
  const taken = new Set(existing.map(key));
  return names.map((name) => {
    const repeated = taken.has(key(name));
    taken.add(key(name));
    return repeated;
  });
}

/** 교재 이름에 이름이 들어 있는 양식. 여럿이면 가장 자세한 이름을 고른다. */
export function matchTemplate<T extends { name: string }>(
  bookName: string,
  templates: readonly T[],
): T | undefined {
  return templates
    .filter((item) => key(bookName).includes(key(item.name)))
    .sort((a, b) => b.name.length - a.name.length)[0];
}
