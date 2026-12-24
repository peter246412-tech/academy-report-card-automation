export const AREAS = ["reading", "writing", "grammar", "listening", "vocabulary"] as const;
export type Area = (typeof AREAS)[number];

export const AREA_LABELS: Record<Area, string> = {
  reading: "Reading",
  writing: "Writing",
  grammar: "Grammar",
  listening: "Listening",
  vocabulary: "Vocabulary",
};

export const isArea = (value: unknown): value is Area => AREAS.includes(value as Area);

/** 본문을 넣고 시험지를 만드는 영역. Writing은 알파 문장 은행을 쓰고, 나머지는 이름만 등록한다. */
export const hasBody = (area: Area) => area === "reading" || area === "grammar";

/** 반 기본 교재와 성적표의 교재 칸 3개에서 고를 수 있는 영역. */
export const BOOK_FIELD_AREAS = {
  vocab_book: ["vocabulary"],
  wg_book: ["writing", "grammar"],
  rl_book: ["reading", "listening"],
} as const satisfies Record<string, readonly Area[]>;
export type BookField = keyof typeof BOOK_FIELD_AREAS;
export type BookNames = Record<BookField, string[]>;
