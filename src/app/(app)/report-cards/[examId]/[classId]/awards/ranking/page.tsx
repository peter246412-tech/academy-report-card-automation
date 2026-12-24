import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { Paper, PaperStack, PrintHelp } from "@/components/print/paper";
import {
  AWARD_CRITERIA,
  AWARD_LABELS,
  EXAM_KIND_LABELS,
  SUBJECT_LABELS,
  SUBJECTS,
} from "@/lib/config/report";
import { getAwardPreview, listExamClasses } from "@/lib/data/reports";
import { getOutputSettings } from "@/lib/data/settings";
import { formatFullDate } from "@/lib/dates";
import { termLabel } from "@/lib/terms";
import { cn } from "@/lib/utils";
import { loadExamClass } from "../../load";
import { REASON_LABELS, scoreText } from "../labels";
import { PrintButton } from "../print/print-button";
import "./ranking.css";

export const metadata: Metadata = { title: { absolute: "시상 순위표" } };

const ROWS_PER_PAGE = 28;

export default async function RankingPrintPage({
  params,
  searchParams,
}: PageProps<"/report-cards/[examId]/[classId]/awards/ranking">) {
  const { examId, classId } = await params;
  const { term: requestedTerm, criteria: requested, top } = await searchParams;
  const path = `/report-cards/${examId}/${classId}/awards`;
  const { exam, item, term } = await loadExamClass(
    { examId, classId },
    requestedTerm,
    `${path}/ranking`,
  );
  const row = (await listExamClasses()).find(
    (candidate) => candidate.exam_id === exam.id && candidate.class_id === item.id,
  );
  if (!row) notFound();

  const subjects = SUBJECTS.filter((subject) => row.subjects.includes(subject));
  const criteria =
    AWARD_CRITERIA.find(
      (value) =>
        value === requested &&
        (value === "total" || value === "average" || row.subjects.includes(value)),
    ) ?? "total";
  const count = typeof top === "string" && /^\d{1,2}$/.test(top) ? Number(top) : 3;
  const [preview, { value: settings }] = await Promise.all([
    getAwardPreview(exam.id, item.id, criteria),
    getOutputSettings(),
  ]);

  const rows = [
    ...preview.ranking.map((student) => ({
      ...student,
      place: `${student.rank}위`,
      wins: student.rank <= count,
      note: student.rank <= count ? "시상" : "",
    })),
    ...preview.unranked.map((student) => ({
      ...student,
      total: null,
      average: null,
      place: "–",
      wins: false,
      note: REASON_LABELS[student.reason],
    })),
  ];
  const pages = Array.from({ length: Math.ceil(rows.length / ROWS_PER_PAGE) }, (_, index) =>
    rows.slice(index * ROWS_PER_PAGE, (index + 1) * ROWS_PER_PAGE),
  );

  return (
    <>
      <div className="mb-9 print:hidden">
        <PageHeader
          title={`${row.class_name_snapshot} 순위표 인쇄`}
          description={`${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]} · ${AWARD_LABELS[criteria]} 기준, 상위 ${count}위까지 시상`}
          back={{ href: `${path}?criteria=${criteria}`, label: "시상" }}
          actions={pages.length > 0 && <PrintButton count={pages.length} />}
        />
        {pages.length === 0 ? (
          <p className="rounded-xl border bg-card px-6 py-10 text-center">
            아직 학생이 없습니다. 성적 입력 화면의 [응시 학생]에서 학생을 넣어 주세요.
          </p>
        ) : (
          <>
            {preview.missing.length > 0 && (
              <p className="rounded-lg bg-notice px-3 py-2 text-sm text-notice-foreground">
                미입력 학생이 있어 순위가 바뀔 수 있습니다: {preview.missing.join(", ")}
              </p>
            )}
            <PrintHelp size={settings.paper} />
          </>
        )}
      </div>
      {pages.length > 0 && (
        <PaperStack size={settings.paper}>
          {pages.map((students, index) => (
            <Paper
              key={index}
              id={String(index)}
              size={settings.paper}
              label={`순위표 ${index + 1}쪽`}
            >
              <div className="ranking">
                <div className="ranking-title">
                  {row.class_name_snapshot} {AWARD_LABELS[criteria]} 순위표
                </div>
                <div className="ranking-about">
                  <span>
                    {termLabel(term)} {EXAM_KIND_LABELS[exam.kind]}
                  </span>
                  <span>
                    {formatFullDate(new Date().toISOString())} 인쇄
                    {pages.length > 1 && ` · ${index + 1}/${pages.length}쪽`}
                  </span>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>순위</th>
                      <th>이름</th>
                      {subjects.map((subject) => (
                        <th key={subject}>{SUBJECT_LABELS[subject]}</th>
                      ))}
                      <th>총점</th>
                      <th>평균</th>
                      <th>비고</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => (
                      <tr key={student.student_id} className={cn(student.wins && "ranking-win")}>
                        <td>{student.place}</td>
                        <td className="ranking-name">{student.name}</td>
                        {subjects.map((subject) => (
                          <td key={subject}>{scoreText(student.scores[subject])}</td>
                        ))}
                        <td>{student.total ?? "–"}</td>
                        <td>{student.average?.toFixed(1) ?? "–"}</td>
                        <td>{student.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Paper>
          ))}
        </PaperStack>
      )}
    </>
  );
}
