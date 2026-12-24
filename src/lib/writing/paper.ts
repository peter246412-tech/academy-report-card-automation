import { mixesEnglish, questionKey, UNIT_SIZE, type Sentence } from "./sentences";
import { sortUnits } from "./units";

export const QUESTION_COUNT = 25;

/** 출제할 때의 문장 그대로. 문장 은행을 고쳐도 이미 만든 시험지는 바뀌지 않는다. */
export type Question = { sentence_id: string; unit: string; korean: string; english: string };
export type Quota = { unit: string; count: number };
export type Draw = { ok: true; sentences: Sentence[] } | { ok: false; reason: string };

/** 범위가 2~4개일 때 단원마다 낼 문항 수. */
const SPLITS: Record<number, number[]> = { 2: [12, 13], 3: [8, 8, 9], 4: [6, 6, 6, 7] };

/** 단원마다 몇 문항씩 낼지 정한다. bankUnits는 순서대로 있어야 한다. */
export function quotas(units: readonly string[], bankUnits: readonly string[]): Quota[] | null {
  if (units.length === 1) {
    // 한 단원이면 그 단원 전체와 직전 단원에서. 첫 단원은 다음 단원에서 가져온다.
    const at = bankUnits.indexOf(units[0]);
    const extra = bankUnits[at === 0 ? 1 : at - 1];
    if (at < 0 || !extra) return null;
    return [
      { unit: units[0], count: UNIT_SIZE },
      { unit: extra, count: QUESTION_COUNT - UNIT_SIZE },
    ];
  }
  return SPLITS[units.length]?.map((count, index) => ({ unit: units[index], count })) ?? null;
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** 학생 한 명의 25문항을 뽑아 섞는다. 배분을 지킬 수 없으면 채우지 않고 이유를 돌려준다. */
export function drawQuestions(
  units: readonly string[],
  bank: readonly Sentence[],
  random: () => number = Math.random,
): Draw {
  const plan = quotas(units, sortUnits(bank.map((item) => item.unit)));
  if (!plan) return { ok: false, reason: "이 범위로는 출제 규칙을 정할 수 없습니다." };

  const usable = new Map(
    plan.map(({ unit }) => [unit, bank.filter((item) => item.unit === unit && !item.excluded)]),
  );
  const short = plan.flatMap(({ unit, count }) => {
    const available = new Set(usable.get(unit)!.map((item) => questionKey(item.korean))).size;
    if (available >= count) return [];
    const excluded = bank.filter((item) => item.unit === unit && item.excluded).length;
    return [
      `${unit} 단원에서 ${count}문항이 필요한데 낼 수 있는 문장이 ${available}개입니다` +
        (excluded > 0 ? ` (출제 제외 ${excluded}개).` : "."),
    ];
  });
  if (short.length > 0) return { ok: false, reason: short.join(" ") };

  // 단원끼리 같은 문제가 있으면 먼저 뽑은 쪽 때문에 모자랄 수 있어 몇 번 다시 뽑는다.
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const used = new Set<string>();
    const picked = plan.flatMap(({ unit, count }) => {
      const chosen: Sentence[] = [];
      for (const item of shuffle(usable.get(unit)!, random)) {
        const key = questionKey(item.korean);
        if (chosen.length === count || used.has(key)) continue;
        used.add(key);
        chosen.push(item);
      }
      return chosen;
    });
    if (picked.length === QUESTION_COUNT) return { ok: true, sentences: shuffle(picked, random) };
  }
  return { ok: false, reason: "단원끼리 같은 문제가 있어 겹치지 않게 25문항을 채울 수 없습니다." };
}

/** 같은 단원에서 아직 안 쓴 문장으로 한 문항만 바꾼다. 바꿀 문장이 없으면 null. */
export function replaceQuestion(
  questions: readonly Question[],
  index: number,
  bank: readonly Sentence[],
  random: () => number = Math.random,
): string[] | null {
  const target = questions[index];
  if (!target) return null;
  const used = new Set(questions.map((item) => questionKey(item.korean)));
  const [next] = shuffle(
    bank.filter(
      (item) => item.unit === target.unit && !item.excluded && !used.has(questionKey(item.korean)),
    ),
    random,
  );
  if (!next) return null;
  return questions.map((item, at) => (at === index ? next.id : item.sentence_id));
}

export type Check = {
  /** 이대로 나눠 주면 안 되는 문제. 인쇄에서 뺀다. */
  errors: string[];
  /** 출제한 뒤 문장 은행에서 고친 문장의 번호. */
  changed: number[];
};

/** 저장하거나 인쇄하기 전에 한 학생의 문항을 처음부터 다시 확인한다. */
export function checkQuestions(
  units: readonly string[],
  questions: readonly Question[],
  bank: readonly Sentence[],
): Check {
  const errors: string[] = [];
  if (questions.length !== QUESTION_COUNT) {
    errors.push(`${QUESTION_COUNT}문항이어야 하는데 ${questions.length}문항입니다.`);
  }

  const plan = quotas(units, sortUnits(bank.map((item) => item.unit)));
  if (!plan) errors.push("범위에 맞는 출제 규칙이 없습니다.");
  else {
    for (const { unit, count } of plan) {
      const actual = questions.filter((item) => item.unit === unit).length;
      if (actual !== count)
        errors.push(`${unit} 단원은 ${count}문항이어야 하는데 ${actual}문항입니다.`);
    }
    const outside = questions.filter((item) => !plan.some(({ unit }) => unit === item.unit));
    if (outside.length > 0) errors.push(`범위 밖의 문항이 ${outside.length}개 있습니다.`);
  }

  const keys = questions.map((item) => questionKey(item.korean));
  const repeated = keys.flatMap((key, index) => (keys.indexOf(key) < index ? [index + 1] : []));
  if (repeated.length > 0) errors.push(`같은 문제가 두 번 나옵니다: ${numbers(repeated)}.`);

  const leaked = questions.flatMap((item, index) =>
    questions.some(({ english }) => item.korean.toLowerCase().includes(english.toLowerCase()))
      ? [index + 1]
      : [],
  );
  if (leaked.length > 0) errors.push(`문제에 영어 정답이 들어 있습니다: ${numbers(leaked)}.`);

  const byId = new Map(bank.map((item) => [item.id, item]));
  const changed = questions.flatMap((item, index) => {
    const source = byId.get(item.sentence_id);
    const same =
      source?.unit === item.unit &&
      source.korean === item.korean &&
      source.english === item.english;
    return same ? [] : [index + 1];
  });
  return { errors, changed };
}

export const numbers = (list: readonly number[]) => `${list.join(", ")}번`;

/** 처음 넣을 때 출제에서 뺄지. 문장마다 화면에서 바꿀 수 있다. */
export const excludedByDefault = mixesEnglish;
