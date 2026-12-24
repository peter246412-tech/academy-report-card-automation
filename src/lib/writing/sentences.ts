import { cleanText } from "@/lib/validation";
import type { DocxLine } from "./docx";
import { compareUnits } from "./units";

export type Sentence = {
  id: string;
  unit: string;
  sort_no: number;
  korean: string;
  english: string;
  excluded: boolean;
  updated_at: string;
};

export type ParsedSentence = {
  /** 파일에서 몇 번째 문단인지. */
  line: number;
  unit: string;
  korean: string;
  english: string;
  /** 번호가 빠지거나 어긋난 것처럼 파일 모양에서 찾은 문제. */
  note: string | null;
};
export type ParsedBank = {
  sentences: ParsedSentence[];
  /** 문장으로 읽지 않은 줄. */
  skipped: { line: number; unit: string | null; text: string }[];
  notes: string[];
};

/** 원자료에서 한 단원에 있어야 하는 문장 수. */
export const UNIT_SIZE = 20;

const HANGUL = /[가-힣]/;
const NUMBER = /^(\d{1,3})\s*[.)]\s*/;
/** "8나는"처럼 점 없이 붙은 번호. "3월 10일이다."의 숫자는 문장의 일부다. */
const BARE_NUMBER =
  /^(\d{1,3})(?=[가-힣])(?!(?:월|일|시|분|년|살|명|개|번|층|학년|마리|권|잔|주|달|세|원|장|대))/;

/** 같은 문제인지 비교할 때 쓴다. 띄어쓰기와 끝의 문장부호 차이는 무시한다. */
export const questionKey = (korean: string) => korean.replace(/\s+/g, "").replace(/[.?!]+$/, "");

/** 문제에 적어도 정답을 알려주지 않는 문법 낱말. */
const GRAMMAR_WORDS = new Set(
  (
    "a an the be am is are was were been being do does did have has had going to able will would " +
    "shall should can could may might must ought need used let make get not never " +
    "when while before after until since as soon if unless because although though so that than " +
    "who whom whose which what where why how and or but too enough"
  ).split(" "),
);

/**
 * 한국어 문제에 정답에 쓸 영어 낱말이 그대로 있는지. 이런 문장은 처음부터 출제에서 뺀다.
 * 대문자로 시작하는 이름(Tom, Joseon)과 "(when을 뒤에 쓰기)" 같은 한국어 설명은 괜찮다.
 */
export function leaksAnswer(korean: string, english: string): boolean {
  const answer = new Set(english.toLowerCase().match(/[a-z]+/g) ?? []);
  const question = korean.replace(/\([^)]*\)/g, (hint) => (HANGUL.test(hint) ? "" : hint));
  return (question.match(/[A-Za-z]+/g) ?? []).some(
    (word) => /^[a-z]/.test(word) && !GRAMMAR_WORDS.has(word) && answer.has(word),
  );
}

/** 뒤에 말이 더 있어야 하는 낱말로 정답이 끝나면 덜 쓴 문장일 수 있다. */
const UNFINISHED =
  /\b(likes?|wants?|needs?|has|have|had|makes?|made|buys?|bought|gives?|gave|takes?|took|puts?|a|an|the|my|your|his|its|our|their|to|of|at|and|or|but|is|am|are|was|were)[.?!]?$/i;

/** "What a day it is!"처럼 동사로 끝나도 되는 문장. */
const CLAUSE = /\b(what|who|how|where|when|which|why|that)\b/i;

/** 문장 하나에서 사람이 확인할 점. 저장을 막지는 않는다. */
export function sentenceIssues({ korean, english }: { korean: string; english: string }): string[] {
  const issues: string[] = [];
  if (!korean) issues.push("한국어 문제가 없습니다");
  else if (!HANGUL.test(korean)) issues.push("문제에 한글이 없습니다");
  else if (!/[.?!)]$/.test(korean)) issues.push("문제 끝에 문장부호가 없습니다");
  if (!english) issues.push("영어 정답이 없습니다");
  else {
    if (HANGUL.test(english)) issues.push("정답에 한글이 있습니다");
    if (UNFINISHED.test(english) && !CLAUSE.test(english))
      issues.push("정답이 덜 끝난 문장일 수 있습니다");
    if (!/[.?!]["”’']?$/.test(english)) issues.push("정답 끝에 문장부호가 없습니다");
    if (/^[a-z]/.test(english)) issues.push("정답이 소문자로 시작합니다");
  }
  return issues;
}

/** "Alpha 1-1" 아래에 한국어 문제와 영어 정답이 번갈아 나오는 원자료를 읽는다. */
export function parseSentences(lines: readonly DocxLine[]): ParsedBank {
  const sentences: ParsedSentence[] = [];
  const skipped: ParsedBank["skipped"] = [];
  const notes: string[] = [];
  const units: string[] = [];
  let unit: string | null = null;
  let count = 0;
  /** 정답을 기다리는 문제. */
  let waiting: ParsedSentence | null = null;

  lines.forEach((source, index) => {
    const line = index + 1;
    const text = cleanText(source.text);
    if (!text) return;

    const heading = /^alpha\s*(\d{1,2})\s*-\s*(\d{1,2})$/i.exec(text);
    if (heading) {
      unit = `${Number(heading[1])}-${Number(heading[2])}`;
      if (units.includes(unit)) notes.push(`${unit} 단원 제목이 두 번 나옵니다.`);
      else units.push(unit);
      count = sentences.filter((item) => item.unit === unit).length;
      waiting = null;
      return;
    }
    if (!unit) {
      skipped.push({ line, unit, text });
      return;
    }

    const bare = BARE_NUMBER.exec(text);
    const number = NUMBER.exec(text) ?? (Number(bare?.[1]) === count + 1 ? bare : null);
    const body = number ? text.slice(number[0].length) : text;
    const isQuestion =
      HANGUL.test(body) || (number !== null && /\d/.test(body) && !/[a-z]/i.test(body));
    if (isQuestion) {
      count += 1;
      const note =
        number && Number(number[1]) !== count
          ? `파일의 번호는 ${number[1]}번입니다`
          : !number && !source.listed
            ? "문제 번호가 없습니다"
            : null;
      waiting = { line, unit, korean: body, english: "", note };
      sentences.push(waiting);
      return;
    }

    const answer = cleanText(body.replace(/^[-–—•·]\s*/, ""));
    if (!/[a-z]/i.test(answer)) skipped.push({ line, unit, text });
    else if (waiting) {
      waiting.english = answer;
      waiting = null;
    } else {
      count += 1;
      sentences.push({ line, unit, korean: "", english: answer, note: null });
    }
  });

  if (units.some((item, index) => index > 0 && compareUnits(units[index - 1], item) > 0)) {
    notes.push("파일의 단원 순서가 1-1, 1-2 순서와 다릅니다. 앱에서는 번호 순서로 씁니다.");
  }
  for (const item of units) {
    const size = sentences.filter((sentence) => sentence.unit === item).length;
    if (size !== UNIT_SIZE)
      notes.push(`${item} 단원은 ${size}문장입니다. ${UNIT_SIZE}문장이어야 합니다.`);
  }
  return { sentences, skipped, notes };
}

/** 같은 한국어 문제가 다른 곳에도 있는 문장. 값은 겹치는 단원이다. */
export function findDuplicates(
  sentences: readonly { unit: string; korean: string }[],
): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const { unit, korean } of sentences) {
    const key = questionKey(korean);
    if (key) found.set(key, [...(found.get(key) ?? []), unit]);
  }
  for (const [key, units] of found) if (units.length < 2) found.delete(key);
  return found;
}
