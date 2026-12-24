import "server-only";
import { getDb } from "@/lib/db";
import type { Question } from "@/lib/writing/paper";
import type { Sentence } from "@/lib/writing/sentences";
import { compareUnits } from "@/lib/writing/units";
import { isUuid } from "./school";

/** 단원 순, 단원 안에서는 번호순. */
export async function listSentences(): Promise<Sentence[]> {
  const rows = await (await getDb()).list<Sentence>("writing_sentences");
  return rows.sort((a, b) => compareUnits(a.unit, b.unit) || a.sort_no - b.sort_no);
}

export type WritingTestRow = {
  id: string;
  term_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  class_count: number;
  student_count: number;
  undrawn_count: number;
};

/** 최근에 만든 시험지부터. */
export async function listWritingTests(termId: string): Promise<WritingTestRow[]> {
  const rows = await (await getDb()).list<WritingTestRow>("writing_test_list", { term_id: termId });
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getWritingTest(id: string): Promise<WritingTestRow | undefined> {
  if (!isUuid(id)) return undefined;
  return (await (await getDb()).list<WritingTestRow>("writing_test_list", { id }))[0];
}

export type WritingStudentRow = {
  id: string;
  test_id: string;
  test_class_id: string;
  sort_no: number;
  student_id: string | null;
  student_name: string;
  units: string[];
  questions: Question[] | null;
  updated_at: string;
};
export type WritingClass = {
  id: string;
  sort_no: number;
  class_id: string | null;
  class_name: string;
  reading_range: string;
  students: WritingStudentRow[];
};

/** 넣은 순서 그대로의 반과 학생. 시험지와 채점지가 모두 이 순서를 쓴다. */
export async function listWritingClasses(testId: string): Promise<WritingClass[]> {
  const db = await getDb();
  const [classes, students] = await Promise.all([
    db.list<Omit<WritingClass, "students">>("writing_test_class_list", { test_id: testId }),
    db.list<WritingStudentRow>("writing_test_students", { test_id: testId }),
  ]);
  students.sort((a, b) => a.sort_no - b.sort_no);
  return classes
    .sort((a, b) => a.sort_no - b.sort_no)
    .map((item) => ({
      ...item,
      students: students.filter((student) => student.test_class_id === item.id),
    }));
}

export async function getWritingStudent(id: string): Promise<WritingStudentRow | undefined> {
  return (await (await getDb()).list<WritingStudentRow>("writing_test_students", { id }))[0];
}
