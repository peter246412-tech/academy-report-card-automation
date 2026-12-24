import { classNameKey, type ClassRow } from "@/lib/classes";
import { SUBJECTS, type Subject } from "@/lib/config/report";
import type { ClassKind } from "@/lib/config/school";
import { cellValue, type CellField, type ExamClassRow, type ReportCardRow } from "@/lib/report-cards";
import type { ScoreImportRow } from "@/lib/score-import";
import { cleanText } from "@/lib/validation";

export type ImportStudent = {
  id: string;
  name: string;
  legacy_id: string | null;
  regular_class_name: string | null;
};

/** 같은 이름이 있어 사람이 골라야 하는 줄의 선택. 학생 id, 새 학생, 건너뛰기. */
export type ImportChoice = string | "new" | "skip";

export type PlannedRow = {
  row: ScoreImportRow;
  className: string;
  /** choose: 어느 학생인지 골라야 한다. error: CSV를 고쳐야 한다. */
  status: "existing" | "new" | "choose" | "skip" | "error";
  studentId: string | null;
  /** 비어 있지 않으면 화면에서 고를 수 있는 줄이다. */
  candidates: ImportStudent[];
  canChoose: boolean;
  errors: string[];
  warnings: string[];
  /** 이미 입력된 값과 CSV 값이 다른 칸 수. */
  differs: number;
};

export type NewClass = {
  kind: ClassKind;
  name: string;
  levelId: string | null;
  days: string | null;
  timeSlot: string | null;
};

export type ImportPlan = {
  rows: PlannedRow[];
  newClasses: NewClass[];
  /** 이 시험에서 처음 시작하는 반과, CSV에 점수가 있는 평가 과목. */
  examClasses: { className: string; subjects: Subject[] }[];
};

/** 예전 시트에서 이름이 바뀐 반. */
const RENAMED: Record<string, string> = { preinter4: "Inter2" };

/** 가져올 줄 중 빈칸이 아닌 값. */
export function importedCells(row: ScoreImportRow): [CellField, string][] {
  const cells: [CellField, string | null][] = [
    ...SUBJECTS.flatMap((subject): [CellField, string | null][] => [
      [`score.${subject}`, row.subjects[subject].score],
      [`comment.${subject}`, row.subjects[subject].comment],
    ]),
    ["rating_vocabulary", row.ratings.vocabulary],
    ["rating_homework", row.ratings.homework],
    ["rating_participation", row.ratings.participation],
    ["vocab_book", row.books.vocab],
    ["wg_book", row.books.wg],
    ["rl_book", row.books.rl],
    ["school_grade", row.schoolGrade ? String(row.schoolGrade) : null],
  ];
  return cells.filter((cell): cell is [CellField, string] => cell[1] !== null);
}

export function planImport({
  rows,
  students,
  classes,
  levels,
  cards,
  examClasses,
  choices = {},
}: {
  rows: readonly ScoreImportRow[];
  students: readonly ImportStudent[];
  classes: readonly Pick<ClassRow, "id" | "kind" | "name" | "is_active">[];
  levels: readonly { id: string; name: string }[];
  /** 고른 시험에 이미 있는 성적표. */
  cards: readonly ReportCardRow[];
  examClasses: readonly Pick<ExamClassRow, "class_id">[];
  /** CSV 줄 번호별 선택. */
  choices?: Record<number, ImportChoice>;
}): ImportPlan {
  const activeClass = (kind: ClassKind, name: string) =>
    classes.find(
      (item) =>
        item.is_active && item.kind === kind && classNameKey(item.name) === classNameKey(name),
    );
  const byLegacyId = new Map(
    students.flatMap((student) => (student.legacy_id ? [[student.legacy_id, student]] : [])),
  );
  const cardByStudent = new Map(cards.map((card) => [card.student_id, card]));
  const usedStudents = new Map<string, number>();
  const newNames = new Map<string, number>();
  const newClasses = new Map<string, NewClass>();

  const planned = rows.map((row): PlannedRow => {
    const className = RENAMED[classNameKey(row.className)] ?? row.className;
    const errors = [...row.errors];
    const warnings: string[] = [];

    const exact = row.legacyId ? byLegacyId.get(row.legacyId) : undefined;
    // 학생ID가 서로 다르면 이름이 같아도 다른 학생이다.
    const candidates = exact
      ? []
      : students.filter(
          (student) =>
            cleanText(student.name) === row.name && (!student.legacy_id || !row.legacyId),
        );
    const sameClass = candidates.filter(
      (student) =>
        student.regular_class_name &&
        classNameKey(student.regular_class_name) === classNameKey(className),
    );
    const nameKey = `${classNameKey(className)}/${row.name}`;
    const repeated = !row.legacyId && newNames.has(nameKey);
    const canChoose = !exact && (repeated || (candidates.length > 0 && !isCertain()));
    function isCertain() {
      return candidates.length === 1 && sameClass.length === 1;
    }

    let status: PlannedRow["status"];
    let studentId: string | null = null;
    const choice = canChoose ? choices[row.line] : undefined;
    if (exact) {
      status = "existing";
      studentId = exact.id;
      if (cleanText(exact.name) !== row.name) {
        warnings.push(`학생ID가 같은 학생의 이름이 다릅니다 (등록된 이름 ${exact.name})`);
      }
    } else if (canChoose) {
      const chosen = candidates.find((student) => student.id === choice);
      status = chosen ? "existing" : choice === "new" || choice === "skip" ? choice : "choose";
      studentId = chosen?.id ?? null;
    } else if (candidates.length > 0) {
      status = "existing";
      studentId = candidates[0].id;
    } else status = "new";
    if (!row.legacyId) newNames.set(nameKey, row.line);

    if (studentId && status !== "skip") {
      const first = usedStudents.get(studentId);
      if (first) errors.push(`${first}번째 줄과 같은 학생입니다`);
      else usedStudents.set(studentId, row.line);
    }

    const regular = activeClass("regular", className);
    let level: { id: string } | undefined;
    if (row.className && !regular) {
      level = levels.find(
        ({ name }) => classNameKey(className).replace(/\d+$/, "") === classNameKey(name),
      );
      if (!level) errors.push(`없는 반입니다. 레벨을 알 수 없어 만들 수 없습니다 (${className})`);
    }

    const card = studentId ? cardByStudent.get(studentId) : undefined;
    if (card && card.class_id !== regular?.id) {
      warnings.push(`이 시험에 이미 ${card.class_name_snapshot} 반으로 기록되어 있어 반은 그대로 둡니다`);
    }
    const grammarScore = row.subjects.grammar.score;
    if (grammarScore !== null && grammarScore !== "X" && !row.grammarClassName && !card?.grammar_class_id) {
      warnings.push(
        "Grammar 점수가 있지만 문법반이 없어 ‘해당 없음’이 됩니다. 저장한 뒤 ‘학년 · 교재’에서 문법반을 골라 주세요",
      );
    }
    const differs = card
      ? importedCells(row).filter(([field, value]) => {
          const current = cellValue(card, field);
          return current !== "" && current !== value;
        }).length
      : 0;

    if (errors.length > 0 && status !== "skip") status = "error";
    if (status !== "error" && status !== "skip") {
      if (!regular && level) {
        addClass("regular", className, level.id, row.days || null, row.timeSlot || null);
      }
      if (row.grammarClassName && !activeClass("grammar", row.grammarClassName)) {
        addClass("grammar", row.grammarClassName, null, null, null);
      }
    }
    return {
      row,
      className,
      status,
      studentId,
      candidates,
      canChoose,
      errors,
      warnings,
      differs,
    };
  });

  function addClass(
    kind: ClassKind,
    name: string,
    levelId: string | null,
    days: string | null,
    timeSlot: string | null,
  ) {
    const key = `${kind}/${classNameKey(name)}`;
    if (!newClasses.has(key)) newClasses.set(key, { kind, name, levelId, days, timeSlot });
  }

  const started = new Set(examClasses.map((item) => item.class_id));
  const subjectsByClass = new Map<string, { className: string; subjects: Set<Subject> }>();
  for (const item of planned) {
    if (item.status === "error" || item.status === "skip") continue;
    const existing = activeClass("regular", item.className);
    if (existing && started.has(existing.id)) continue;
    const key = classNameKey(item.className);
    const entry = subjectsByClass.get(key) ?? {
      className: existing?.name ?? item.className,
      subjects: new Set<Subject>(),
    };
    for (const subject of SUBJECTS) {
      if (item.row.subjects[subject].score !== null) entry.subjects.add(subject);
    }
    subjectsByClass.set(key, entry);
  }

  return {
    rows: planned,
    newClasses: [...newClasses.values()],
    examClasses: [...subjectsByClass.values()].map(({ className, subjects }) => ({
      className,
      subjects: SUBJECTS.filter((subject) => subjects.size === 0 || subjects.has(subject)),
    })),
  };
}
