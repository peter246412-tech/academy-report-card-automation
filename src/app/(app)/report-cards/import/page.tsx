import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { getRole } from "@/lib/auth/viewer";
import { EXAM_KIND_LABELS } from "@/lib/config/report";
import { can, permittedRoles } from "@/lib/config/staff";
import { listExamClasses, listExams, listReportCards } from "@/lib/data/reports";
import { getClassFormOptions, listClasses, listStudents } from "@/lib/data/school";
import { listTerms } from "@/lib/data/terms";
import { resolveTerm, termLabel } from "@/lib/terms";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "기존 성적 가져오기" };

export default async function ImportPage({ searchParams }: PageProps<"/report-cards/import">) {
  const [params, terms, role] = await Promise.all([searchParams, listTerms(), getRole()]);
  const term = resolveTerm(terms, typeof params.term === "string" ? params.term : null);
  const exams = term ? await listExams(term.id) : [];
  const exam = exams.find((item) => item.id === params.exam) ?? exams.at(-1);
  const back = { href: `/report-cards?exam=${exam?.id ?? ""}`, label: "성적표 작성" };

  if (!term || !exam || term.status === "locked") {
    return (
      <PageHeader
        title="기존 성적 가져오기"
        description={
          term?.status === "locked"
            ? "잠긴 분기에는 가져올 수 없습니다."
            : "먼저 성적표 작성에서 시험을 만들어 주세요."
        }
        back={back}
      />
    );
  }

  if (!can(role, "grades")) {
    return (
      <PageHeader
        title="기존 성적 가져오기"
        description={`성적 가져오기는 ${permittedRoles("grades")} 계정만 할 수 있습니다.`}
        back={back}
      />
    );
  }

  const [students, classes, options, cards, examClasses] = await Promise.all([
    listStudents(),
    listClasses(),
    getClassFormOptions(),
    listReportCards({ exam_id: exam.id }),
    listExamClasses(),
  ]);
  return (
    <>
      <PageHeader
        title="기존 성적 가져오기"
        description={`${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]} 시험에 저장합니다. 저장하기 전에 미리 확인할 수 있어요.`}
        back={back}
      />
      <ImportForm
        examId={exam.id}
        termStart={term.startDate}
        students={students.map(({ id, name, legacy_id, regular_class_name }) => ({
          id,
          name,
          legacy_id,
          regular_class_name,
        }))}
        classes={classes}
        levels={options.levels}
        canRegister={can(role, "students") && can(role, "classes")}
        cards={cards}
        examClasses={examClasses.filter((row) => row.exam_id === exam.id)}
      />
    </>
  );
}
