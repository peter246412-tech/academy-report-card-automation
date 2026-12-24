import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { AWARD_CRITERIA, EXAM_KIND_LABELS, SUBJECTS } from "@/lib/config/report";
import { can } from "@/lib/config/staff";
import { getAwardPreview, getExamClass, listAwards, listReportCards } from "@/lib/data/reports";
import { termLabel } from "@/lib/terms";
import { loadExamClass } from "../load";
import { AwardBoard } from "./award-board";

export const metadata: Metadata = { title: "시상" };

export default async function AwardsPage({
  params,
  searchParams,
}: PageProps<"/report-cards/[examId]/[classId]/awards">) {
  const { examId, classId } = await params;
  const { term: requestedTerm, criteria: requested } = await searchParams;
  const path = `/report-cards/${examId}/${classId}`;
  const { exam, item, term, locked } = await loadExamClass(
    { examId, classId },
    requestedTerm,
    `${path}/awards`,
  );
  const [row, cards] = await Promise.all([
    getExamClass(exam.id, item.id),
    listReportCards({ exam_id: exam.id, class_id: item.id }),
  ]);
  if (!row) notFound();

  const canEdit = can(await getRole(), "grades");
  // 이 반에서 아무도 보지 않은 과목은 순위표에 넣지 않는다.
  const subjects = SUBJECTS.filter((subject) =>
    cards.some((card) => card.is_target && card.scores[subject]),
  );
  const available = AWARD_CRITERIA.filter(
    (value) => value === "total" || value === "average" || subjects.includes(value),
  );
  const criteria = available.find((value) => value === requested) ?? "total";
  const [preview, awards] = await Promise.all([
    getAwardPreview(exam.id, item.id, criteria),
    listAwards(exam.id, item.id),
  ]);

  return (
    <>
      <PageHeader
        title={`${row.class_name_snapshot} 시상`}
        description={`${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]} · 정규반 안에서 순위를 매기고 Grammar도 총점에 넣어요.`}
        back={{ href: path, label: "성적 입력" }}
      />
      {!canEdit && !locked && <ViewOnly permission="grades" what="시상 확정은" />}
      <AwardBoard
        key={criteria}
        examId={exam.id}
        classId={item.id}
        criteria={criteria}
        available={available}
        subjects={subjects}
        className={row.class_name_snapshot}
        preview={preview}
        awards={awards}
        readOnly={locked || !canEdit}
      />
    </>
  );
}
