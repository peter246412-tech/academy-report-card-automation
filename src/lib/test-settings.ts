// 시험지를 만들 때 고르는 네 가지와 배점 규칙. 반마다 기본값을 둔다(classes.test_*).

export const QUESTION_COUNTS = [15, 20, 25, 30] as const;
export type QuestionCount = (typeof QUESTION_COUNTS)[number];

export const DIFFICULTIES = {
  original: "교재 문제 그대로",
  basic: "기본",
  hard: "어려움",
} as const;
export type Difficulty = keyof typeof DIFFICULTIES;

export const QUESTION_LANGUAGES = { ko: "한국어", en: "영어", mixed: "섞기" } as const;
export type QuestionLanguage = keyof typeof QUESTION_LANGUAGES;

export type TestSettings = {
  questionCount: QuestionCount;
  /** 서술형 개수. 나머지가 객관식이고, 서술형은 뒤쪽 번호에 둔다. */
  writtenCount: number;
  difficulty: Difficulty;
  language: QuestionLanguage;
};

/** 문항 수를 고르면 제안하는 서술형 개수. 다섯 문항에 하나꼴이다. */
export const suggestWritten = (questionCount: QuestionCount): number => questionCount / 5;

/** DB의 classes.test_* 기본값과 같다. */
export const DEFAULT_TEST_SETTINGS: TestSettings = {
  questionCount: 20,
  writtenCount: suggestWritten(20),
  difficulty: "basic",
  language: "ko",
};

/** 번호 순서의 배점. 합은 늘 100점이다. */
export function questionPoints(questionCount: QuestionCount): number[] {
  const [early, late, change] = {
    15: [6, 8, 10],
    20: [5, 5, 20],
    25: [4, 4, 25],
    30: [3, 4, 20],
  }[questionCount];
  return Array.from({ length: questionCount }, (_, index) => (index < change ? early : late));
}
