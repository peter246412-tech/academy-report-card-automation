import { classNameKey } from "@/lib/classes";
import { cleanText } from "@/lib/validation";

export type RosterLine = {
  line: number;
  days: string;
  timeSlot: string;
  className: string;
  name: string;
};

export type RosterEntry = RosterLine & {
  classId: string | null;
  /** 등록할 수 없는 이유. */
  error: string | null;
  /** 등록할 수는 있지만 확인이 필요한 이유. */
  warnings: string[];
  /** 처음부터 등록 대상으로 골라 둘지. 동명이인일 수 있으면 사람이 직접 고른다. */
  selected: boolean;
};

type KnownClass = { id: string; name: string; days: string | null; time_slot: string | null };
type KnownStudent = { name: string; status: string; regular_class_name: string | null };

/** 엑셀에서 복사한 "요일 / 시간 / 반 이름 / 학생 이름" 4열을 읽는다. 탭이나 |로 나뉜 줄을 받는다. */
export function parseRoster(text: string): RosterLine[] {
  const lines: RosterLine[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const cells = raw.includes("\t")
      ? raw.split("\t")
      : raw.trim().replace(/^\||\|$/g, "").split("|");
    const [days = "", timeSlot = "", className = "", name = ""] = cells.map(cleanText);
    if (![days, timeSlot, className, name].some(Boolean)) return;
    if (className === "반 이름" || name === "학생 이름") return;
    lines.push({ line: index + 1, days, timeSlot, className, name });
  });
  return lines;
}

const timeKey = (value: string) => value.replace(/\s/g, "").replace(/[~–—]/g, "-");

export function checkRoster(
  lines: readonly RosterLine[],
  classes: readonly KnownClass[],
  students: readonly KnownStudent[],
): RosterEntry[] {
  const classByKey = new Map(classes.map((item) => [classNameKey(item.name), item]));
  const pasted = new Map<string, number>();
  for (const { name } of lines) pasted.set(name, (pasted.get(name) ?? 0) + 1);

  return lines.map((line) => {
    const matched = classByKey.get(classNameKey(line.className));
    const error = !line.name
      ? "학생 이름이 없습니다"
      : !line.className
        ? "반 이름이 없습니다"
        : !matched
          ? "없는 반입니다"
          : null;

    const warnings: string[] = [];
    const namesakes = students.filter((student) => student.name === line.name);
    if (line.name && namesakes.length > 0) {
      const where = namesakes.map((s) => s.regular_class_name ?? "반 없음").join(", ");
      warnings.push(`같은 이름의 학생이 있습니다 (${where})`);
    }
    if (line.name && pasted.get(line.name)! > 1) warnings.push("명단에 같은 이름이 있습니다");
    const mayBeSamePerson = warnings.length > 0;

    if (
      matched &&
      ((line.days && matched.days && line.days !== matched.days) ||
        (line.timeSlot && matched.time_slot && timeKey(line.timeSlot) !== timeKey(matched.time_slot)))
    ) {
      warnings.push(
        `반 시간표와 다릅니다 (${[matched.days, matched.time_slot].filter(Boolean).join(" ")})`,
      );
    }

    return {
      ...line,
      classId: matched?.id ?? null,
      error,
      warnings,
      selected: !error && !mayBeSamePerson,
    };
  });
}
