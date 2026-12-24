import "server-only";
import { compareClasses, type ClassRow } from "@/lib/classes";
import type { ClassKind, GuardianRelation, StudentStatus } from "@/lib/config/school";
import type { StaffRole } from "@/lib/config/staff";
import { getDb } from "@/lib/db";

export type StudentRow = {
  id: string;
  name: string;
  school_grade: number | null;
  status: StudentStatus;
  enrolled_at: string;
  paused_at: string | null;
  withdrawn_at: string | null;
  updated_at: string;
  regular_class_id: string | null;
  regular_class_name: string | null;
  grammar_class_id: string | null;
  grammar_class_name: string | null;
  legacy_id: string | null;
};

export type EnrollmentRow = {
  id: string;
  student_id: string;
  student_name: string;
  student_status: StudentStatus;
  school_grade: number | null;
  class_id: string;
  class_name: string;
  class_kind: ClassKind;
  start_date: string;
  end_date: string | null;
};

export type ClassFormOptions = {
  levels: { id: string; name: string }[];
  days: string[];
  timeSlots: string[];
  teachers: TeacherRow[];
};

export const isUuid = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export async function listClasses(): Promise<ClassRow[]> {
  return (await (await getDb()).list<ClassRow>("class_list")).sort(compareClasses);
}

export async function getClass(id: string): Promise<ClassRow | undefined> {
  if (!isUuid(id)) return undefined;
  return (await (await getDb()).list<ClassRow>("class_list", { id }))[0];
}

export async function listStudents(): Promise<StudentRow[]> {
  const rows = await (await getDb()).list<StudentRow>("student_list");
  return rows.sort((a, b) => a.name.localeCompare(b.name, "ko") || a.id.localeCompare(b.id));
}

export async function getStudent(id: string): Promise<StudentRow | undefined> {
  if (!isUuid(id)) return undefined;
  return (await (await getDb()).list<StudentRow>("student_list", { id }))[0];
}

/** 학생을 삭제하면 함께 지워지는 기록. locked면 잠긴 분기에 기록이 있어 지울 수 없다. */
export type StudentRecords = { cards: number; papers: number; history: number; locked: boolean };
export async function getStudentRecords(id: string): Promise<StudentRecords> {
  return (await getDb()).call<StudentRecords>("student_records", { p_id: id });
}

/** 반을 삭제하면 함께 지워지는 기록. students는 지금 배정된 학생 수. */
export type ClassRecords = { students: number; cards: number; history: number; locked: boolean };
export async function getClassRecords(id: string): Promise<ClassRecords> {
  return (await getDb()).call<ClassRecords>("class_records", { p_id: id });
}

export type StudentContactRow = {
  id: string;
  phone: string | null;
  guardians: { relation: GuardianRelation; phone: string }[];
  care_pickup: boolean;
  care_school: string | null;
  care_phone: string | null;
  care_extension: string | null;
  updated_at: string;
  updated_by_name: string | null;
};

/** 아직 적은 연락처가 없으면 undefined. */
export async function getStudentContact(id: string): Promise<StudentContactRow | undefined> {
  return (await (await getDb()).list<StudentContactRow>("student_contact_list", { id }))[0];
}

/** 최근 배정부터. */
export async function listEnrollments(
  filter: { student_id: string } | { class_id: string },
): Promise<EnrollmentRow[]> {
  const rows = await (await getDb()).list<EnrollmentRow>("enrollment_history", filter);
  return rows.sort(
    (a, b) =>
      b.start_date.localeCompare(a.start_date) ||
      (b.end_date ?? "9999").localeCompare(a.end_date ?? "9999") ||
      a.student_name.localeCompare(b.student_name, "ko"),
  );
}

export async function getClassFormOptions(): Promise<ClassFormOptions> {
  const db = await getDb();
  const [levels, settings, teachers] = await Promise.all([
    db.list<{ id: string; name: string; sort_order: number }>("levels"),
    db.list<{ key: string; value: unknown }>("settings"),
    listTeachers(),
  ]);
  const setting = (key: string) =>
    (settings.find((row) => row.key === key)?.value ?? []) as string[];
  return {
    levels: levels.sort((a, b) => a.sort_order - b.sort_order),
    days: setting("class_days"),
    timeSlots: setting("class_time_slots"),
    teachers,
  };
}

export type TeacherRow = {
  id: string;
  name: string;
  email: string | null;
  is_active: boolean;
  has_account: boolean;
  role: StaffRole | null;
  updated_at: string;
};

/** 담당으로 고를 수 있는 사람. 목록에서 뺀 사람은 제외한다. */
export async function listTeachers(): Promise<TeacherRow[]> {
  const rows = await (await getDb()).list<TeacherRow>("teacher_list");
  return rows
    .filter((teacher) => teacher.is_active)
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

export type TeacherChangeRow = {
  id: string;
  from_name: string | null;
  to_name: string | null;
  changed_at: string;
  changed_by_name: string | null;
};

/** 최근 변경부터. */
export async function listTeacherChanges(classId: string): Promise<TeacherChangeRow[]> {
  const rows = await (
    await getDb()
  ).list<TeacherChangeRow>("class_teacher_changes", { class_id: classId });
  return rows.sort((a, b) => b.changed_at.localeCompare(a.changed_at));
}
