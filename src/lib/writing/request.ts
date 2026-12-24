import { classNameKey, currentClassName } from "@/lib/classes";
import { cleanText } from "@/lib/validation";
import { parseRange, rangeProblem } from "./units";

export type RequestClass = {
  line: number;
  name: string;
  /** 반 이름 옆에 적은 인원. 없으면 null. */
  headcount: number | null;
  students: { line: number; name: string; range: string }[];
  /** 리딩·리스닝 범위. Writing에는 쓰지 않고 반별로 저장만 한다. */
  reading: string[];
};
export type ParsedRequest = {
  classes: RequestClass[];
  /** 완전히 같은 내용으로 두 번 적혀 한 번만 넣은 반. */
  repeated: string[];
  /** 무슨 뜻인지 알 수 없어 넣지 않은 줄. */
  unclear: { line: number; text: string }[];
};

const HEADER = /^[<＜〈]\s*(.+?)\s*[>＞〉]\s*(?:\(?\s*(\d+)\s*명\s*\)?)?$/;
const DIVIDER = /^[-–—_=]{3,}$/;
/** Writing이 아닌 다른 시험의 범위를 적은 줄. */
const OTHER_TEST =
  /^(?:알파\s*(?:리딩|리스닝)|alpha\s*(?:reading|listening)|리딩|reading|리스닝|listening|듣기|w\.?\s?w\.?\s?p?\b)/i;

/** 원장님이 보낸 글에서 반, 학생, 범위를 읽는다. 알 수 없는 표기는 고치지 않고 그대로 남긴다. */
export function parseRequest(text: string): ParsedRequest {
  const found: RequestClass[] = [];
  const unclear: ParsedRequest["unclear"] = [];
  let current: RequestClass | undefined;
  let afterDivider = false;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const content = cleanText(raw);
    if (!content) return;

    const header = HEADER.exec(content);
    if (header) {
      current = {
        line,
        name: header[1],
        headcount: header[2] ? Number(header[2]) : null,
        students: [],
        reading: [],
      };
      found.push(current);
      afterDivider = false;
      return;
    }
    if (DIVIDER.test(content)) {
      afterDivider = true;
      return;
    }
    if (current && OTHER_TEST.test(content)) {
      current.reading.push(content);
      return;
    }

    const student =
      /^([가-힣]{2,5}[A-Za-z]?)\s+(\S.*)$/.exec(content) ??
      /^([가-힣]{2,5})(\d.*)$/.exec(content) ??
      /^([가-힣]{2,4})$/.exec(content);
    const range = student?.[2] ?? "";
    if (current && student && (range === "" ? !afterDivider : /\d/.test(range))) {
      current.students.push({ line, name: student[1], range });
    } else if (current && afterDivider) {
      current.reading.push(content);
    } else if (current || (student && parseRange(range))) {
      unclear.push({ line, text: content });
    }
    // 첫 반이 나오기 전의 인사말은 넘어간다.
  });

  const classes: RequestClass[] = [];
  const repeated: string[] = [];
  for (const item of found) {
    const same = classes.find((other) => classSignature(other) === classSignature(item));
    if (!same) classes.push(item);
    else {
      repeated.push(item.name);
      same.reading.push(...item.reading.filter((line) => !same.reading.includes(line)));
    }
  }
  return { classes, repeated, unclear };
}

const classSignature = (item: RequestClass) =>
  JSON.stringify([
    classNameKey(item.name),
    item.students.map(({ name, range }) => [name, parseRange(range) ?? range]),
  ]);

/** 화면에서 확인하고 고치는 표. 저장할 때도 이 모양으로 보낸다. */
export type DraftClass = {
  key: string;
  /** 글에 적힌 반 이름. */
  name: string;
  /** 시스템의 반. 아직 못 정했으면 null, 적힌 이름 그대로 쓰면 AS_WRITTEN. */
  classId: string | null;
  /** 학생 대부분이 명단에서는 다른 반일 때, 글에 적힌 반(없으면 null)과 명단의 반. */
  mismatch: { written: string | null; roster: string } | null;
  headcount: number | null;
  reading: string;
  students: DraftStudent[];
};
export type DraftStudent = {
  key: string;
  name: string;
  /** 시스템의 학생. classId와 같은 규칙이다. */
  studentId: string | null;
  range: string;
};
export const AS_WRITTEN = "as-written";

export type RosterStudent = {
  id: string;
  name: string;
  status: string;
  regular_class_id: string | null;
  regular_class_name: string | null;
};
export type RosterClass = { id: string; name: string };

/** 누구인지 하나로 정해질 때만 시스템의 학생과 잇는다. 학생 대부분이 다른 반이면 명단의 반을 쓴다. */
export function toDraft(
  classes: readonly RequestClass[],
  rosterClasses: readonly RosterClass[],
  students: readonly RosterStudent[],
): DraftClass[] {
  return classes.map((item) => {
    const matched = rosterClasses.find(
      (candidate) => classNameKey(candidate.name) === classNameKey(currentClassName(item.name)),
    );
    const written = matched?.id ?? null;
    const roster = mostlyIn(item, written, rosterClasses, students);
    const classId = roster ?? written;
    return {
      key: `${item.line}`,
      name: item.name,
      classId,
      mismatch: roster ? { written, roster } : null,
      headcount: item.headcount,
      reading: item.reading.join("\n"),
      students: item.students.map((student) => ({
        key: `${item.line}-${student.line}`,
        name: student.name,
        studentId: findStudent(student.name, classId, students),
        range: student.range,
      })),
    };
  });
}

/** 글에 적힌 반이 아닌데 학생의 절반이 넘게 속한 반. 없으면 null. */
function mostlyIn(
  item: RequestClass,
  written: string | null,
  rosterClasses: readonly RosterClass[],
  students: readonly RosterStudent[],
): string | null {
  const names = new Set(item.students.map((student) => student.name));
  const count = (classId: string | null) =>
    new Set(
      students
        .filter(
          (known) =>
            known.regular_class_id === classId &&
            known.status !== "withdrawn" &&
            names.has(known.name),
        )
        .map((known) => known.name),
    ).size;
  const inWritten = written ? count(written) : 0;
  const found = rosterClasses.find(({ id }) => {
    const size = id === written ? 0 : count(id);
    return size > names.size / 2 && size > inWritten;
  });
  return found?.id ?? null;
}

/** 그 반에 한 명 있으면 그 학생, 그 반에는 없고 명단 전체에 한 명뿐이면 다른 반이어도 그 학생이다. */
export function findStudent(
  name: string,
  classId: string | null,
  students: readonly RosterStudent[],
): string | null {
  const same = students.filter((item) => item.name === name && item.status !== "withdrawn");
  const inClass = same.filter((item) => item.regular_class_id === classId);
  const found = inClass.length > 0 ? inClass : same;
  return found.length === 1 ? found[0].id : null;
}

export type DraftIssues = {
  /** 반마다 확인할 점. */
  classes: Map<string, string[]>;
  students: Map<string, string[]>;
  /** 이미 시험지가 있어 그대로 두는 학생. */
  kept: Set<string>;
};

/** 저장하기 전에 사람이 정해야 할 것. 하나라도 있으면 출제하지 않는다. */
export function checkDraft(
  draft: readonly DraftClass[],
  students: readonly RosterStudent[],
  bankUnits: readonly string[],
  /** 이 시험지에 이미 있는 학생. */
  existing: ReadonlySet<string> = new Set(),
): DraftIssues {
  const issues: DraftIssues = { classes: new Map(), students: new Map(), kept: new Set() };
  const seenClass = new Set<string>();
  const seenStudent = new Set<string>();

  for (const item of draft) {
    const problems: string[] = [];
    const id = item.classId && item.classId !== AS_WRITTEN ? item.classId : classNameKey(item.name);
    if (!item.classId) problems.push("반 목록에 없는 이름입니다. 반을 골라 주세요");
    if (seenClass.has(id))
      problems.push("같은 반이 다른 내용으로 두 번 있습니다. 하나를 빼 주세요");
    seenClass.add(id);
    if (item.students.length === 0) problems.push("학생이 없습니다");
    if (problems.length > 0) issues.classes.set(item.key, problems);

    for (const student of item.students) {
      if (student.studentId && existing.has(student.studentId)) {
        issues.kept.add(student.key);
        continue;
      }
      const found: string[] = [];
      if (!student.studentId) found.push(unlinkedReason(student.name, students));
      const who =
        student.studentId && student.studentId !== AS_WRITTEN
          ? student.studentId
          : `${id}|${student.name}`;
      if (seenStudent.has(who)) found.push("같은 학생이 두 번 있습니다");
      seenStudent.add(who);
      const range = rangeProblem(student.range, bankUnits);
      if (range) found.push(range);
      if (found.length > 0) issues.students.set(student.key, found);
    }
  }
  return issues;
}

function unlinkedReason(name: string, students: readonly RosterStudent[]): string {
  const same = students.filter((student) => student.name === name);
  const current = same.filter((student) => student.status !== "withdrawn");
  if (same.length === 0) return "학생 명단에 없는 이름입니다";
  if (current.length === 0) return "퇴원한 학생입니다";
  if (current.length === 1) return "누구인지 골라 주세요";
  return `같은 이름이 여러 명입니다 (${current.map((s) => s.regular_class_name ?? "반 없음").join(", ")})`;
}
