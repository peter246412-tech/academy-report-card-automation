import "server-only";
import { compareClasses, type ClassRow } from "@/lib/classes";
import type { ClassKind, StudentStatus } from "@/lib/config/school";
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
  teachers: { id: string; name: string }[];
};

const isUuid = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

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
  const [levels, settings, profiles] = await Promise.all([
    db.list<{ id: string; name: string; sort_order: number }>("levels"),
    db.list<{ key: string; value: unknown }>("settings"),
    db.list<{ id: string; name: string; is_active: boolean }>("profiles"),
  ]);
  const setting = (key: string) =>
    (settings.find((row) => row.key === key)?.value ?? []) as string[];
  return {
    levels: levels.sort((a, b) => a.sort_order - b.sort_order),
    days: setting("class_days"),
    timeSlots: setting("class_time_slots"),
    teachers: profiles
      .filter((profile) => profile.is_active)
      .sort((a, b) => a.name.localeCompare(b.name, "ko"))
      .map(({ id, name }) => ({ id, name })),
  };
}
