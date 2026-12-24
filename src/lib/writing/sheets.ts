import { checkQuestions, drawQuestions, numbers, type Question } from "./paper";
import type { Sentence } from "./sentences";
import { rangeLabel } from "./units";

type TestStudent = {
  id: string;
  student_name: string;
  units: string[];
  questions: Question[] | null;
  updated_at: string;
};
type TestClass = { id: string; class_name: string; students: TestStudent[] };

/** 시험지와 채점지에 함께 쓰는 학생 한 명. 두 장의 순서가 어긋나지 않게 같은 목록에서 만든다. */
export type SheetStudent = {
  id: string;
  updatedAt: string;
  classId: string;
  className: string;
  name: string;
  range: string;
  questions: Question[];
};
export type TestReview = {
  /** 넣은 반 순서, 반 안의 학생 순서 그대로. */
  ready: SheetStudent[];
  /** 출제하지 못했거나 검증에 걸려 인쇄에서 빼는 학생과 이유. */
  blocked: { id: string; name: string; className: string; reason: string }[];
  /** 출제한 뒤 문장 은행에서 고친 문장이 있는 학생. */
  changed: { name: string; numbers: string }[];
};

/** 저장된 시험지를 원자료와 다시 대조해 인쇄할 학생을 고른다. */
export function reviewTest(classes: readonly TestClass[], bank: readonly Sentence[]): TestReview {
  const review: TestReview = { ready: [], blocked: [], changed: [] };
  for (const item of classes) {
    for (const student of item.students) {
      const who = { id: student.id, name: student.student_name, className: item.class_name };
      if (!student.questions) {
        const draw = drawQuestions(student.units, bank);
        const reason = draw.ok ? "이제 출제할 수 있습니다. [출제하기]를 눌러 주세요." : draw.reason;
        review.blocked.push({ ...who, reason });
        continue;
      }
      const { errors, changed } = checkQuestions(student.units, student.questions, bank);
      if (errors.length > 0) {
        review.blocked.push({ ...who, reason: errors.join(" ") });
        continue;
      }
      if (changed.length > 0) review.changed.push({ name: who.name, numbers: numbers(changed) });
      review.ready.push({
        ...who,
        updatedAt: student.updated_at,
        classId: item.id,
        range: rangeLabel(student.units),
        questions: student.questions,
      });
    }
  }
  return review;
}

/** 채점지는 A4 한 장에 두 명씩 놓는다. */
export function pairs<T>(items: readonly T[]): T[][] {
  return Array.from({ length: Math.ceil(items.length / 2) }, (_, index) =>
    items.slice(index * 2, index * 2 + 2),
  );
}
