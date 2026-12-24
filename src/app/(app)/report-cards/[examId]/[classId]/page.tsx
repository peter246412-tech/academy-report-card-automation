import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getPolishProvider } from "@/lib/ai";
import { getRole } from "@/lib/auth/viewer";
import { EXAM_KIND_LABELS, SUBJECTS } from "@/lib/config/report";
import { can } from "@/lib/config/staff";
import { listAverages, listExamClasses, listReportCards } from "@/lib/data/reports";
import { listClasses, listStudents } from "@/lib/data/school";
import { termLabel } from "@/lib/terms";
import { StudentsDialog, SubjectsDialog } from "./class-dialogs";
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
  const { exam, item, term, locked } = await loadExamClass(
    { examId, classId },
    (await searchParams).term,
    path,
  );
  const role = await getRole();
  const canScore = can(role, "scores");
  const canGrade = can(role, "grades");
  const [examClasses, examCards, averages, students, classes] = await Promise.all([
    listExamClasses(),
    listReportCards({ exam_id: exam.id }),
    listAverages(exam.id),
    listStudents(),
    listClasses(),
  ]);
  const started = new Map(
    examClasses.filter((row) => row.exam_id === exam.id).map((row) => [row.class_id, row]),
  );
  const row = started.get(item.id);
  const isRegular = item.kind === "regular";
  if (isRegular && !row) notFound();

  const cards = examCards.filter(
    (card) =>
      card.is_target &&
      (isRegular
        ? card.class_id === item.id
        : card.grammar_class_id === item.id &&
          started.get(card.class_id)?.subjects.includes("grammar")),
  );
  const targets = new Set(
    examCards.filter((card) => card.is_target).map((card) => card.student_id),
  );
  // 대상에서 뺀 학생은 원래 기록된 반에서만 다시 넣을 수 있다.
  const recorded = new Map(examCards.map((card) => [card.student_id, card.class_id]));
  const addable = students
    .filter(
      (student) => !targets.has(student.id) && (recorded.get(student.id) ?? item.id) === item.id,
    )
    .map((student) => ({
      id: student.id,
      name: student.name,
      className: student.regular_class_name,
      inClass:
        recorded.has(student.id) ||
        (student.regular_class_id === item.id && student.status === "enrolled"),
    }))
    .sort((a, b) => Number(b.inClass) - Number(a.inClass));
  const waiting = students.filter(
    (student) =>
      student.status === "enrolled" &&
      !recorded.has(student.id) &&
      (isRegular ? student.regular_class_id : student.grammar_class_id) === item.id,
  );

  return (
    <>
      <PageHeader
        title={row?.class_name_snapshot ?? `문법반 ${item.name}`}
        description={`${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]} · 학생 ${cards.length}명`}
        back={{ href: `/report-cards?exam=${exam.id}`, label: "성적표 작성" }}
        actions={
          row &&
          canGrade &&
          !locked && (
            <>
              <StudentsDialog examId={exam.id} classId={item.id} cards={cards} addable={addable} />
              <SubjectsDialog
                key={row.subjects.join()}
                examId={exam.id}
                classId={item.id}
                subjects={row.subjects}
              />
            </>
          )
        }
      />
      {!locked && !canGrade && (
        <ViewOnly
          permission="grades"
          what="평가와 코멘트, 시상은"
          lead={canScore ? "점수만 입력할 수 있습니다." : undefined}
        />
      )}
      {!locked && canGrade && waiting.length > 0 && (
        <p className="mb-5 rounded-lg bg-notice px-3 py-2 text-sm text-notice-foreground">
          {isRegular
            ? `지금 이 반 재원생 중 ${waiting.map((student) => student.name).join(", ")} 학생은 표에 없습니다. 오른쪽 위 [응시 학생]에서 넣을 수 있습니다.`
            : `${waiting.map((student) => student.name).join(", ")} 학생은 정규반에서 입력을 시작하면 여기에 나옵니다.`}
        </p>
      )}
      <ClassWorkspace
        kind={item.kind}
        classId={item.id}
        cards={cards}
        subjects={row ? SUBJECTS.filter((subject) => row.subjects.includes(subject)) : ["grammar"]}
        averages={averages}
        grammarClasses={classes
          .filter(
            (option) =>
              option.kind === "grammar" &&
              (option.is_active || cards.some((card) => card.grammar_class_id === option.id)),
          )
          .map(({ id, name }) => ({ id, name }))}
        canScore={canScore && !locked}
        canGrade={canGrade && !locked}
        aiReady={getPolishProvider() !== null}
        awardsHref={isRegular ? `${path}/awards?term=${term.id}` : null}
      />
    </>
  );
}
