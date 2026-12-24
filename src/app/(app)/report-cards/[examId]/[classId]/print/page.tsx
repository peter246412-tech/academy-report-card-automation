import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { EXAM_KIND_LABELS, SUBJECTS } from "@/lib/config/report";
import { getExam, listAverages, listExamClasses, listReportCards } from "@/lib/data/reports";
import { getOutputSettings, listOutputImages } from "@/lib/data/settings";
import { isUuid } from "@/lib/data/school";
import { buildReport, canPrint, printChecks, reportFileName } from "@/lib/report-output";
import { termLabel } from "@/lib/terms";
import { loadExamClass } from "../load";
import { ReportPrint } from "./report-print";
import { StudentPicker } from "./student-picker";

type Props = PageProps<"/report-cards/[examId]/[classId]/print">;

const loadCards = async (examId: string, classId: string) =>
  (await listReportCards({ exam_id: examId, class_id: classId })).filter((card) => card.is_target);

/** 브라우저는 문서 제목을 PDF 파일 이름으로 제안한다. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { examId, classId } = await params;
  const { student } = await searchParams;
  if (!isUuid(examId) || !isUuid(classId)) return {};
  const [exam, cards, classes] = await Promise.all([
    getExam(examId),
    loadCards(examId, classId),
    listExamClasses(),
  ]);
  const row = classes.find((item) => item.exam_id === examId && item.class_id === classId);
  if (!exam || !row) return {};
  const chosen = cards.find((card) => card.id === student);
  return {
    title: {
      absolute: reportFileName(exam.output_month, row.class_name_snapshot, chosen?.student_name),
    },
  };
}

export default async function PrintPage({ params, searchParams }: Props) {
  const { examId, classId } = await params;
  const { term: requestedTerm, student } = await searchParams;
  const path = `/report-cards/${examId}/${classId}`;
  const { exam, item, term } = await loadExamClass(
    { examId, classId },
    requestedTerm,
    `${path}/print`,
  );
  const row = (await listExamClasses()).find(
    (candidate) => candidate.exam_id === exam.id && candidate.class_id === item.id,
  );
  if (!row) notFound();

  const [cards, averages, { value: settings }, images] = await Promise.all([
    loadCards(exam.id, item.id),
    listAverages(exam.id),
    getOutputSettings(),
    listOutputImages(),
  ]);
  const subjects = SUBJECTS.filter((subject) => row.subjects.includes(subject));
  const chosen = cards.find((card) => card.id === student);
  const targets = chosen ? [chosen] : cards;

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={`${row.class_name_snapshot} 성적표 인쇄`}
          description={`${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]} · 학생 1명이 한 장에 인쇄됩니다.`}
          back={{ href: path, label: "성적 입력" }}
          actions={
            cards.length > 0 && (
              <StudentPicker
                value={chosen?.id ?? ""}
                students={cards.map((card) => ({ id: card.id, name: card.student_name }))}
              />
            )
          }
        />
      </div>
      {cards.length === 0 ? (
        <p className="rounded-xl border bg-card px-6 py-10 text-center">
          인쇄할 학생이 없습니다. <TermLink href={path}>성적 입력</TermLink> 화면의 [응시 학생]에서
          학생을 넣어 주세요.
        </p>
      ) : (
        <ReportPrint
          reports={targets
            .filter((card) => canPrint(card, subjects))
            .map((card) => buildReport(card, subjects, averages, settings.show))}
          frame={{
            title: exam.report_title,
            commentTitle: exam.comment_section_title,
            logo: images.logo,
          }}
          paper={settings.paper}
          checks={printChecks(targets, subjects, settings.show)}
          awardsConfirmed={row.award_count > 0}
          path={path}
          fileNames={Object.fromEntries(
            targets.map((card) => [
              card.id,
              reportFileName(exam.output_month, row.class_name_snapshot, card.student_name),
            ]),
          )}
          zipName={reportFileName(exam.output_month, row.class_name_snapshot)}
        />
      )}
    </>
  );
}
