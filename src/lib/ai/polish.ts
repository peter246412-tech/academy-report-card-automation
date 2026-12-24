import type { Subject } from "@/lib/config/report";
import { givenName, studentOpening } from "@/lib/student-name";

/** AI에 보내는 코멘트. 학생 이름은 이미 가려져 있다. */
export type MaskedComment = { subject: Subject; comment: string };

/** 다른 AI로 바꿀 때는 이 함수 하나만 새로 만든다. */
export type PolishProvider = (comments: MaskedComment[]) => Promise<Partial<Record<Subject, string>>>;

/** 화면에 그대로 보여줄 수 있는 실패 이유. */
export class PolishError extends Error {}

const SELF = "[학생]";
const LETTER = "가-힣A-Za-z";
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 이름을 찾는 식. 한 글자 이름은 '훈련' 같은 낱말과 겹치므로 호칭처럼 쓰인 곳만 본다. */
function namePattern(name: string): string {
  if ([...name].length > 1) return escape(name);
  return `(?<![${LETTER}])${escape(name)}(?=(?:이(?:는|가|를|의|도|와|에게)?|은|는)(?![${LETTER}]))`;
}

/** 이 학생은 [학생], 다른 학생은 [이름1]처럼 바꾼다. restore는 다른 학생 이름만 되돌린다. */
export function maskNames(studentName: string, allNames: readonly string[]) {
  const variants = (full: string) => {
    const joined = full.normalize("NFC").replace(/\s+/g, "");
    const given = givenName(full);
    return [full.normalize("NFC").trim(), joined, joined.match(/^[가-힣]+/)?.[0] ?? joined, given];
  };
  const own = new Set(variants(studentName));
  const others = new Set(allNames.flatMap(variants).filter((name) => name && !own.has(name)));
  const names = [...own, ...others].filter(Boolean).sort((a, b) => b.length - a.length);
  const found: string[] = [];

  function mask(comment: string): string {
    const pattern = new RegExp(names.map(namePattern).join("|"), "gu");
    return comment.normalize("NFC").replace(pattern, (match) => {
      if (own.has(match)) return SELF;
      if (!found.includes(match)) found.push(match);
      return `[이름${found.indexOf(match) + 1}]`;
    });
  }

  function restore(text: string): string {
    return text.replace(/\[이름(\d+)\]/g, (token, index) => found[Number(index) - 1] ?? token);
  }

  return { mask, restore };
}

/** AI가 쓴 본문 앞에 '우리 OO이는'을 붙인다. 본문이 이름으로 시작하면 그 부분은 뺀다. */
export function finishComment(polished: string, studentName: string): string {
  const name = givenName(studentName);
  const body = polished
    .trim()
    .replace(
      /^(?:우리\s*)?\[학생\]\s*(?:학생(?:은|는|이|가)?|어린이(?:는|가)?|이는|이가|은|는|이|가)?(?:\s+|[,，:：]\s*|$)/,
      "",
    )
    .replaceAll(SELF, name)
    .trim();
  if (!body) throw new PolishError("AI가 빈 코멘트를 돌려주어 저장하지 않았습니다.");
  if (/\[(학생|이름\d*)/.test(body)) {
    throw new PolishError("AI가 이름 자리를 잘못 돌려주어 저장하지 않았습니다. 다시 시도해 주세요.");
  }
  return `${studentOpening(studentName)} ${body}`;
}

/** 이름을 가리고 보낸 뒤 결과에 호칭을 붙인다. 하나라도 비어 있으면 전체를 실패로 본다. */
export async function polishComments(
  provider: PolishProvider,
  comments: MaskedComment[],
  studentName: string,
  allNames: readonly string[],
): Promise<{ subject: Subject; source: string; polished: string }[]> {
  const { mask, restore } = maskNames(studentName, allNames);
  const result = await provider(
    comments.map(({ subject, comment }) => ({ subject, comment: mask(comment) })),
  );
  return comments.map(({ subject, comment }) => ({
    subject,
    source: comment,
    polished: finishComment(restore(result[subject] ?? ""), studentName),
  }));
}
