export type OcrWord = { text: string; confidence: number; x0: number; x1: number };
/** 위에서 아래로 놓인 한 줄. */
export type OcrLine = { height: number; words: OcrWord[] };

const WORD = /^["'“‘(]*[A-Za-z][A-Za-z'’-]*[.,!?:;"'”’)]*$/;
const isWord = (text: string) => WORD.test(text);

/**
 * 그림에서 읽은 글자 가운데 글로 볼 수 있는 것만 남긴다. 사진 위의 무늬를 글자로 잘못 읽은 것은
 * 확신도가 낮고 낱말 모양이 아니다. 두 쪽을 펼친 그림은 왼쪽을 모두 읽은 뒤 오른쪽을 읽는다.
 */
export function cleanOcr(lines: readonly OcrLine[], width: number, height: number): string {
  const middle = width > height * 1.2 ? width / 2 : Infinity;
  const left: string[] = [];
  const right: string[] = [];
  for (const line of lines) {
    for (const part of splitAtGaps(line, middle)) {
      const text = cleanWords(part);
      if (text) (part[0].x0 < middle ? left : right).push(text);
    }
  }
  return [...left, ...right].join("\n");
}

/** 한 줄로 읽었어도 사이가 넓게 비었거나 가운데를 넘으면 다른 글이다. */
function splitAtGaps({ height, words }: OcrLine, middle: number): OcrWord[][] {
  const parts: OcrWord[][] = [];
  words.forEach((word, index) => {
    const before = words[index - 1];
    const apart =
      !before || word.x0 - before.x1 > height * 2.5 || (before.x0 < middle && word.x0 >= middle);
    if (apart) parts.push([word]);
    else parts.at(-1)!.push(word);
  });
  return parts;
}

/** Unit을 찾을 때 쓰는 표시. 그림 위의 작은 글씨라 흐리게 읽혀도 남긴다. */
const MARK = /(?:^|[^a-z])((?:unit|chapter|lesson|review)\s*\d{1,2})(?!\d)/i;

function cleanWords(words: OcrWord[]): string | null {
  const mark = MARK.exec(words.map((word) => word.text).join(" "))?.[1];
  if (mark) return mark;
  const sure = words.filter((word) => isWord(word.text) && word.confidence >= 80).length;
  const kept = words.flatMap((word, index) => {
    // 기울지 않은 I는 세로줄로 읽힌다.
    if (/^[|l]$/.test(word.text) && /^[a-z']/.test(words[index + 1]?.text ?? "")) return ["I"];
    // 확실한 낱말이 이어지는 줄에서는 조금 흐리게 읽힌 낱말도 살린다.
    const least = sure >= 2 && isWord(word.text) ? 35 : 60;
    return word.confidence >= least && /[A-Za-z0-9가-힣]|^[-–—:?!&]$/.test(word.text)
      ? [word.text]
      : [];
  });
  while (kept.length > 0 && !/[A-Za-z0-9가-힣]/.test(kept[0])) kept.shift();
  while (kept.length > 0 && !/[A-Za-z0-9가-힣]/.test(kept.at(-1)!)) kept.pop();
  const text = kept.join(" ");
  const readable =
    kept.filter((word) => /[A-Za-z]{2}/.test(word)).length >= 2 ||
    (kept.length <= 2 && sure > 0 && /[A-Za-z]{3}/.test(text));
  return readable ? text : null;
}

/** 글자로 들어 있는 영어가 거의 없으면 본문이 그림인 쪽이다. */
export const needsOcr = (layer: string) => (layer.match(/[A-Za-z]/g)?.length ?? 0) < 80;
