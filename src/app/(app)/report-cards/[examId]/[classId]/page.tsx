import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookLists } from "@/components/app/book-lists";
import { DeleteDialog } from "@/components/app/delete-dialog";
import { MoreActions } from "@/components/app/more-actions";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getPolishProvider } from "@/lib/ai";
import { getRole } from "@/lib/auth/viewer";
import { EXAM_KIND_LABELS, SUBJECTS } from "@/lib/config/report";
import { STUDENT_STATUS_LABELS } from "@/lib/config/school";
import { can } from "@/lib/config/staff";
import { getExamClass, listAverages, listReportCards } from "@/lib/data/reports";
import { listClasses, listStudents } from "@/lib/data/school";
import { listBookNames } from "@/lib/data/textbooks";
import { isBlankCard } from "@/lib/report-cards";
import { termLabel } from "@/lib/terms";
import { deleteExamClass } from "../../actions";
import { AddStudentDialog } from "./class-dialogs";
import { loadExamClass } from "./load";
import { ClassWorkspace } from "./workspace";

export const metadata: Metadata = { title: "성적 입력" };
// AI 다듬기는 붐빌 때 다시 시도하느라 오래 걸릴 수 있다.
export const maxDuration = 300;

export default async function ClassScoresPage({
  params,
  searchParams,
}: PageProps<"/report-cards/[examId]/[classId]">) {
  const { examId, classId } = await params;
  const path = `/report-cards/${examId}/${classId}`;
  const { exam, item, term, locked, followsStudents } = await loadExamClass(
    { examId, classId },
    (await searchParams).term,
    path,
  );
  const canGrade = can(await getRole(), "grades");
  const canEdit = canGrade && !locked;
  const isRegular = item.kind === "regular";
  const [row, examCards, averages, students, classes, bookNames] = await Promise.all([
    isRegular ? getExamClass(exam.id, item.id) : undefined,
    listReportCards({ exam_id: exam.id }),
    listAverages(exam.id),
    listStudents(),
    listClasses(),
    listBookNames(),
  ]);
  if (isRegular && !row) notFound();

  // '응시 안 함'인 학생은 다시 넣을 수 있게 정규반 화면에만 남긴다.
  const members = examCards.filter((card) =>
    isRegular ? card.class_id === item.id : card.is_target && card.grammar_class_id === item.id,
  );
  const cards = members.filter((card) => card.is_listed);
  const withdrawn = members.filter((card) => !card.is_listed && card.is_target);
  const absent = cards.filter((card) => !card.is_target).length;
  const written = members.filter((card) => !isBlankCard(card)).length;
  const recorded = new Set(examCards.map((card) => card.student_id));
  const name =
    row?.class_name_snapshot ?? `문법반 ${cards[0]?.grammar_class_name_snapshot ?? item.name}`;
  const report = `${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]}`;

  return (
    <>
      <PageHeader
        title={name}
        description={`${report} 성적표 · 학생 ${cards.length - absent}명${absent > 0 ? ` · 응시 안 함 ${absent}명` : ""}`}
        back={{ href: `/report-cards?exam=${exam.id}`, label: "성적표 작성" }}
        actions={
          row &&
          canEdit && (
            <MoreActions>
              <AddStudentDialog
                examId={exam.id}
                classId={item.id}
                className={name}
                addable={students
                  .filter((student) => !recorded.has(student.id))
                  .map((student) => ({
                    id: student.id,
                    name: student.name,
                    detail: [
                      student.regular_class_name ?? "반 없음",
                      student.status !== "enrolled" && STUDENT_STATUS_LABELS[student.status],
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  }))}
              />
              <DeleteDialog
                label="이 반 성적표 삭제"
                size="lg"
                title={`${name} 성적표를 삭제할까요?`}
                onDelete={deleteExamClass.bind(null, exam.id, item.id)}
                next={`/report-cards?term=${term.id}&exam=${exam.id}`}
              >
                {written > 0
                  ? `${report} ${name} 성적표를 삭제하면 점수·코멘트 ${written}명분이 함께 삭제됩니다. 확정한 시상도 지워집니다. `
                  : `${report} ${name} 성적표를 삭제합니다. 아직 입력한 점수나 코멘트는 없습니다. `}
                반과 학생은 그대로 남습니다. 삭제한 점수는 되돌릴 수 없습니다.
              </DeleteDialog>
            </MoreActions>
          )
        }
      />
      {!locked && !canGrade && <ViewOnly permission="grades" what="성적은" />}
      <BookLists names={bookNames} />
      <ClassWorkspace
        kind={item.kind}
        classId={item.id}
        cards={cards}
        subjects={isRegular ? [...SUBJECTS] : ["grammar"]}
        averages={averages}
        grammarClasses={classes
          .filter(
            (option) =>
              option.kind === "grammar" &&
              (option.is_active || cards.some((card) => card.grammar_class_id === option.id)),
          )
          .map(({ id, name }) => ({ id, name }))}
        canEdit={canEdit}
        followsStudents={followsStudents}
        aiReady={getPolishProvider() !== null}
        links={
          isRegular
            ? [
                {
                  href: `/report-cards/${exam.id}/awards?term=${term.id}#${item.id}`,
                  label: "시상",
                },
                { href: `${path}/print?term=${term.id}`, label: "성적표 인쇄 · PDF" },
              ]
            : []
        }
      />
      {withdrawn.length > 0 && (
        <p className="mt-4 text-sm">
          퇴원한 학생({withdrawn.map((card) => card.student_name).join(", ")})은 이 화면과 성적표
          인쇄에서 빠지고, 넣은 점수는 반 평균에만 남아 있습니다.
        </p>
      )}
    </>
  );
}
