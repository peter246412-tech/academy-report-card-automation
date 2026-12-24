import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { AWARD_CRITERIA, EXAM_KIND_LABELS, SUBJECTS } from "@/lib/config/report";
import { can } from "@/lib/config/staff";
import {
  getExam,
  listAwardPreviews,
  listAwards,
  listExamClasses,
  listReportCards,
} from "@/lib/data/reports";
import { listClasses } from "@/lib/data/school";
import { listTerms } from "@/lib/data/terms";
import { resolveTerm, termLabel } from "@/lib/terms";
import { AwardBoard, type AwardClass } from "./award-board";

export const metadata: Metadata = { title: "시상" };

/** 한 회차의 모든 반 순위. 정규반 다음에 문법반이다. */
export default async function AwardsPage({
  params,
  searchParams,
}: PageProps<"/report-cards/[examId]/awards">) {
  const { examId } = await params;
  const { term: requestedTerm, criteria: requested } = await searchParams;
  const [exam, terms] = await Promise.all([getExam(examId), listTerms()]);
  const term = terms.find((item) => item.id === exam?.term_id);
  if (!exam || !term) notFound();
  // 위쪽 분기 표시가 성적표의 분기와 어긋나지 않게 맞춘다.
  const shown = resolveTerm(terms, typeof requestedTerm === "string" ? requestedTerm : null);
  if (shown?.id !== term.id) redirect(`/report-cards/${exam.id}/awards?term=${term.id}`);

  const [cards, examClasses, classes, awards, role] = await Promise.all([
    listReportCards({ exam_id: exam.id }),
    listExamClasses(exam.id),
    listClasses(),
    listAwards(exam.id),
    getRole(),
  ]);
  const targets = cards.filter((card) => card.is_target);
  // 아무도 보지 않은 과목은 고를 수 없다.
  const seen = SUBJECTS.filter((subject) => targets.some((card) => card.scores[subject]));
  const available = AWARD_CRITERIA.filter(
    (value) => value === "total" || value === "average" || seen.includes(value),
  );
  const criteria = available.find((value) => value === requested) ?? "total";
  const previews = await listAwardPreviews(exam.id, criteria);

  const items = classes.flatMap((item): AwardClass[] => {
    const preview = previews[item.id];
    if (!preview) return [];
    const isGrammar = item.kind === "grammar";
    const members = targets.filter(
      (card) => (isGrammar ? card.grammar_class_id : card.class_id) === item.id,
    );
    return [
      {
        id: item.id,
        kind: item.kind,
        name: isGrammar
          ? (members[0]?.grammar_class_name_snapshot ?? item.name)
          : (examClasses.find((row) => row.class_id === item.id)?.class_name_snapshot ?? item.name),
        teacherName: item.teacher_name,
        teacherRole: item.teacher_role,
        criteria: isGrammar ? "grammar" : criteria,
        // 이 반에서 아무도 보지 않은 과목은 순위표에 넣지 않는다.
        subjects: isGrammar
          ? ["grammar"]
          : SUBJECTS.filter((subject) => members.some((card) => card.scores[subject])),
        preview,
        awards: awards.filter((award) => award.class_id === item.id),
      },
    ];
  });

  const locked = term.status === "locked";
  const canEdit = can(role, "grades");
  return (
    <>
      <PageHeader
        title="시상"
        description={`${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]} · 반마다 1위부터 보여줘요. 정규반은 Grammar도 총점에 넣고, 문법반은 Grammar 점수로 매겨요.`}
        back={{ href: `/report-cards?exam=${exam.id}`, label: "성적표 작성" }}
      />
      {!canEdit && !locked && <ViewOnly permission="grades" what="시상 확정은" />}
      <AwardBoard
        key={criteria}
        examId={exam.id}
        criteria={criteria}
        available={available}
        classes={items}
        readOnly={locked || !canEdit}
      />
    </>
  );
}
