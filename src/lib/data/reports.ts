import "server-only";
import type { AwardCriteria } from "@/lib/config/report";
import { getDb } from "@/lib/db";
import type {
  AverageRow,
  AwardPreview,
  AwardRank,
  ExamClassRow,
  ExamRow,
  ReportCardRow,
} from "@/lib/report-cards";
import { isUuid } from "./school";

/** 출력월 순서. */
export async function listExams(termId: string): Promise<ExamRow[]> {
  const rows = await (await getDb()).list<ExamRow>("exams", { term_id: termId });
  return rows.sort((a, b) => a.output_month.localeCompare(b.output_month));
}

export async function getExam(id: string): Promise<ExamRow | undefined> {
  if (!isUuid(id)) return undefined;
  return (await (await getDb()).list<ExamRow>("exams", { id }))[0];
}

/** 모든 시험의 반별 평가 과목. 직전 시험에서 복사할 때도 쓴다. */
export async function listExamClasses(): Promise<ExamClassRow[]> {
  return (await getDb()).list<ExamClassRow>("exam_class_list");
}

/** 이름순. 대상에서 뺀 학생도 들어 있다. */
export async function listReportCards(
  filter: { exam_id: string } & ({ class_id?: string } | { grammar_class_id?: string }),
): Promise<ReportCardRow[]> {
  const rows = await (await getDb()).list<ReportCardRow>("report_card_list", filter);
  return rows.sort(
    (a, b) => a.student_name.localeCompare(b.student_name, "ko") || a.id.localeCompare(b.id),
  );
}

export async function listAverages(examId: string): Promise<AverageRow[]> {
  return (await getDb()).list<AverageRow>("exam_averages", { exam_id: examId });
}

export type AwardResultRow = {
  id: string;
  criteria: AwardCriteria;
  top_n: number;
  result: AwardRank[];
  confirmed_at: string;
  confirmed_by_name: string | null;
};

export async function listAwards(examId: string, classId: string): Promise<AwardResultRow[]> {
  return (await getDb()).list<AwardResultRow>("award_result_list", {
    exam_id: examId,
    class_id: classId,
  });
}

export async function getAwardPreview(
  examId: string,
  classId: string,
  criteria: AwardCriteria,
): Promise<AwardPreview> {
  return (await getDb()).call<AwardPreview>("award_preview", {
    p_exam_id: examId,
    p_class_id: classId,
    p_criteria: criteria,
  });
}
