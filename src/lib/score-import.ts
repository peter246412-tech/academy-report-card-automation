import { cleanText } from "@/lib/validation";

// 기존 구글 시트 '성적입력' 탭의 CSV를 새 앱의 형식으로 바꾼다.
// 학생·반과 연결하고 저장하는 일은 가져오기 화면에서 한다.

export const SCORE_SUBJECTS = ["writing", "grammar", "reading", "listening"] as const;
export type ScoreSubject = (typeof SCORE_SUBJECTS)[number];

export const RATINGS = ["Need Improvement", "Good", "Perfect"] as const;
export type Rating = (typeof RATINGS)[number];

/** 0점, 미응시(X), 미입력(null)은 서로 다르다. */
export type ImportedScore = { score: number } | { absent: true } | null;

export type ScoreImportRow = {
  /** CSV에서 이 학생이 시작하는 줄. 코멘트 안의 줄바꿈도 센다. */
  line: number;
  days: string;
  timeSlot: string;
  className: string;
  name: string;
  legacyId: string | null;
  schoolGrade: number | null;
  /** Grammar 평균그룹. 새 앱의 문법반 이름이다. */
  grammarClassName: string | null;
  ratings: Record<"vocabulary" | "homework" | "participation", Rating | null>;
  books: Record<"vocab" | "wg" | "rl", string | null>;
  subjects: Record<ScoreSubject, { score: ImportedScore; comment: string | null }>;
  /** 고치기 전에는 가져올 수 없는 문제. */
  errors: string[];
};

export type ScoreImport = {
  rows: ScoreImportRow[];
  /** 있어야 하는데 없는 열. 비어 있지 않으면 rows도 비어 있다. */
  missingColumns: string[];
};

// 띄어쓰기, 쉼표, 괄호, 대소문자 차이를 무시하고 비교한다. 같은 항목의 열이 여럿이면 앞에서부터 채워진 값을 쓴다.
const COLUMNS = {
  timeSlot: ["시간"],
  className: ["반 이름"],
  name: ["학생 이름"],
  writingScore: ["Writing(Alpha) 점수", "Writing 점수"],
  grammarScore: ["Grammar 점수"],
  readingScore: ["Reading 점수"],
  listeningScore: ["Listening,Speaking 점수", "Listening 점수"],
  vocabulary: ["Vocabulary"],
  homework: ["Homework"],
  participation: ["Participation"],
  vocabBook: ["Vocabulary 교재명"],
  wgBook: ["Writing/Grammar 교재명"],
  rlBook: ["Reading/Listening 교재명"],
  grammarGroup: ["Grammar 평균그룹"],
  grade: ["Grade"],
  writingComment: ["Writing Comment", "Writing(Alpha) Comment"],
  grammarComment: ["Grammar Comment"],
  readingComment: ["Reading Comment"],
  listeningComment: ["Listening Comment", "Listening,Speaking Comment"],
  legacyId: ["학생ID"],
} as const;
type Column = keyof typeof COLUMNS;

const REQUIRED: Column[] = [
  "className",
  "name",
  "writingScore",
  "grammarScore",
  "readingScore",
  "listeningScore",
];

const headerKey = (value: string) =>
  value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** 따옴표 안의 쉼표와 줄바꿈을 살려 읽는다. */
export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const records: { line: number; cells: string[] }[] = [];
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;

  const endRecord = () => {
    records.push({ line: start, cells: [...cells, cell] });
    cells = [];
    cell = "";
  };

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "\n") line++;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else if (char === "\n") {
      endRecord();
      start = line;
    } else cell += char;
  }
  if (cell || cells.length > 0) endRecord();
  return records;
}

export function parseScoreCsv(text: string): ScoreImport {
  const [header, ...records] = parseCsv(text).filter(({ cells }) => cells.some((c) => c.trim()));
  const headerKeys = (header?.cells ?? []).map(headerKey);
  const indexes = Object.fromEntries(
    Object.entries(COLUMNS).map(([column, names]) => [
      column,
      names.flatMap((name) =>
        headerKeys.flatMap((key, index) => (key === headerKey(name) ? [index] : [])),
      ),
    ]),
  ) as Record<Column, number[]>;

  const missingColumns = REQUIRED.filter((column) => indexes[column].length === 0).map(
    (column) => COLUMNS[column][0],
  );
  if (missingColumns.length > 0) return { rows: [], missingColumns };

  const rows = records.map(({ line, cells }): ScoreImportRow => {
    const raw = (column: Column) =>
      indexes[column].map((index) => cells[index] ?? "").find((value) => value.trim()) ?? "";
    const value = (column: Column) => cleanText(raw(column));
    // 코멘트는 줄바꿈까지 원문 그대로 둔다.
    const comment = (column: Column) => raw(column) || null;
    const errors: string[] = [];

    const score = (column: Column): ImportedScore => {
      const input = value(column);
      if (!input) return null;
      if (/^x$/i.test(input)) return { absent: true };
      const number = /^\d+(\.\d+)?$/.test(input) ? Number(input) : NaN;
      if (number >= 0 && number <= 100) return { score: number };
      errors.push(`${COLUMNS[column][0]}를 확인해 주세요 (${input})`);
      return null;
    };
    const rating = (column: Column): Rating | null => {
      const input = value(column);
      if (!input) return null;
      const found = RATINGS.find((item) => item.toLowerCase() === input.toLowerCase());
      if (!found) errors.push(`${COLUMNS[column][0]} 평가를 확인해 주세요 (${input})`);
      return found ?? null;
    };

    const name = value("name");
    const className = value("className");
    if (!name) errors.push("학생 이름이 없습니다");
    if (!className) errors.push("반 이름이 없습니다");

    const grade = value("grade");
    const schoolGrade = /^([1-6])(학년)?$/.exec(grade)?.[1];
    if (grade && !schoolGrade) errors.push(`학년을 확인해 주세요 (${grade})`);
    const group = value("grammarGroup");

    return {
      line,
      // 첫 열은 머리글이 'dnfl'로 잘못 적혀 있어도 요일이다.
      days: cleanText(cells[0] ?? ""),
      timeSlot: value("timeSlot"),
      className,
      name,
      legacyId: value("legacyId") || null,
      schoolGrade: schoolGrade ? Number(schoolGrade) : null,
      grammarClassName: group && group.toLowerCase() !== "default" ? group : null,
      ratings: {
        vocabulary: rating("vocabulary"),
        homework: rating("homework"),
        participation: rating("participation"),
      },
      books: {
        vocab: value("vocabBook") || null,
        wg: value("wgBook") || null,
        rl: value("rlBook") || null,
      },
      subjects: {
        writing: { score: score("writingScore"), comment: comment("writingComment") },
        grammar: { score: score("grammarScore"), comment: comment("grammarComment") },
        reading: { score: score("readingScore"), comment: comment("readingComment") },
        listening: { score: score("listeningScore"), comment: comment("listeningComment") },
      },
      errors,
    };
  });

  const seen = new Map<string, number>();
  for (const row of rows) {
    if (!row.legacyId) continue;
    const first = seen.get(row.legacyId);
    if (first) row.errors.push(`${first}번째 줄과 학생ID가 같습니다`);
    else seen.set(row.legacyId, row.line);
  }
  return { rows, missingColumns };
}
