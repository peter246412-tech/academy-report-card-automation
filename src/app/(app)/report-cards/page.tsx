import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { PageHeader, Section } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { buttonVariants } from "@/components/ui/button";
import {
  EXAM_KIND_LABELS,
  EXAM_KINDS,
  SUBJECT_LABELS,
  SUBJECTS,
  type Subject,
} from "@/lib/config/report";
import { listExamClasses, listExams, listReportCards } from "@/lib/data/reports";
import { listClasses } from "@/lib/data/school";
import { listTerms } from "@/lib/data/terms";
import { previousSubjects } from "@/lib/report-cards";
import { resolveTerm } from "@/lib/terms";
import { cn } from "@/lib/utils";
import { ExamDialog } from "./exam-dialog";
import { StartClassDialog } from "./start-class-dialog";

export const metadata: Metadata = { title: "성적표 작성" };

const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : null);

function InputStatus({ missing, students }: { missing: number; students: number }) {
  if (students === 0) return <span className="text-muted-foreground">학생 없음</span>;
  return missing > 0 ? (
    <span className="rounded-sm bg-notice px-1.5 py-0.5 text-notice-foreground tabular-nums">
      미입력 {missing}명
    </span>
  ) : (
    <span className="rounded-sm bg-success px-1.5 py-0.5 text-success-foreground">입력 완료</span>
  );
}

export default async function ReportCardsPage({ searchParams }: PageProps<"/report-cards">) {
  const [params, terms] = await Promise.all([searchParams, listTerms()]);
  const term = resolveTerm(terms, text(params.term));
  const description = "시험과 반을 고르면 점수와 코멘트를 입력할 수 있어요.";
  if (!term) return <PageHeader title="성적표 작성" description="먼저 홈에서 분기를 열어 주세요." />;

  const [exams, classes, examClasses] = await Promise.all([
    listExams(term.id),
    listClasses(),
    listExamClasses(),
  ]);
  const exam = exams.find((item) => item.id === text(params.exam)) ?? exams.at(-1);
  const locked = term.status === "locked";
  const unusedKinds = EXAM_KINDS.filter((kind) => !exams.some((item) => item.kind === kind));
  const cards = exam
    ? (await listReportCards({ exam_id: exam.id })).filter((card) => card.is_target)
    : [];

  const started = new Map(
    examClasses.filter((item) => item.exam_id === exam?.id).map((item) => [item.class_id, item]),
  );
  const regular = classes.filter(
    (item) => item.kind === "regular" && (started.has(item.id) || (item.is_active && !locked)),
  );
  const grammarCards = cards.filter((card) =>
    started.get(card.class_id)?.subjects.includes("grammar"),
  );
  const grammar = classes.filter(
    (item) =>
      item.kind === "grammar" && grammarCards.some((card) => card.grammar_class_id === item.id),
  );

  return (
    <>
      <PageHeader
        title="성적표 작성"
        description={description}
        actions={
          !locked && (
            <>
              {exam && (
                <>
                  <TermLink
                    plain
                    href={`/report-cards/import?exam=${exam.id}`}
                    className={buttonVariants({ variant: "outline", size: "lg" })}
                  >
                    기존 성적 가져오기
                  </TermLink>
                  <ExamDialog
                    key={exam.updated_at}
                    term={term}
                    exam={exam}
                    kinds={EXAM_KINDS.filter(
                      (kind) => kind === exam.kind || unusedKinds.includes(kind),
                    )}
                  />
                </>
              )}
              {unusedKinds.length > 0 && (
                <ExamDialog key={unusedKinds.join()} term={term} kinds={unusedKinds} />
              )}
            </>
          )
        }
      />

      {exams.length > 0 && (
        <nav aria-label="시험" className="mb-7 flex flex-wrap gap-2">
          {exams.map((item) => (
            <TermLink
              key={item.id}
              plain
              href={`/report-cards?exam=${item.id}`}
              aria-current={item.id === exam?.id ? "page" : undefined}
              className={cn(
                "flex h-11 items-center rounded-full border px-4 text-sm transition-colors md:h-9",
                item.id === exam?.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-secondary-foreground hover:border-gold",
              )}
            >
              {EXAM_KIND_LABELS[item.kind]} · {Number(item.output_month.slice(5, 7))}월
            </TermLink>
          ))}
        </nav>
      )}

      {!exam ? (
        <p className="rounded-xl border bg-card px-6 py-10 text-center text-muted-foreground">
          {locked
            ? "이 분기에는 시험 기록이 없습니다."
            : "아직 만든 시험이 없습니다. 시험 만들기로 시작하세요."}
        </p>
      ) : (
        <div className="flex flex-col gap-9">
          <Section title="정규반" aside={`${regular.length}개`}>
            <DataTable>
              <thead>
                <tr>
                  <Th>반</Th>
                  <Th>평가 과목</Th>
                  <Th className="text-right">학생</Th>
                  <Th className="pl-6">점수</Th>
                  <Th>시상</Th>
                </tr>
              </thead>
              <tbody>
                {regular.map((item) => {
                  const row = started.get(item.id);
                  if (!row) {
                    const copied = previousSubjects(examClasses, item.id, exam);
                    return (
                      <tr key={item.id}>
                        <Td className="text-[0.9375rem] font-semibold">{item.name}</Td>
                        <Td className="text-muted-foreground">시작 전</Td>
                        <Td className="text-right text-muted-foreground tabular-nums">
                          {item.enrolled_count}
                        </Td>
                        <Td colSpan={2} className="pl-6">
                          <StartClassDialog
                            examId={exam.id}
                            termId={term.id}
                            classId={item.id}
                            className={item.name}
                            studentCount={item.enrolled_count}
                            subjects={copied ?? [...SUBJECTS]}
                            copied={copied !== null}
                          />
                        </Td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={item.id} className="hover:bg-muted/60">
                      <Td>
                        <TermLink href={`/report-cards/${exam.id}/${item.id}`}>
                          {row.class_name_snapshot}
                        </TermLink>
                      </Td>
                      <Td className="text-muted-foreground">
                        {SUBJECTS.filter((subject: Subject) => row.subjects.includes(subject))
                          .map((subject) => SUBJECT_LABELS[subject])
                          .join(", ")}
                      </Td>
                      <Td className="text-right tabular-nums">{row.student_count}</Td>
                      <Td className="pl-6">
                        <InputStatus missing={row.missing_count} students={row.student_count} />
                      </Td>
                      <Td>
                        <TermLink href={`/report-cards/${exam.id}/${item.id}/awards`}>
                          {row.award_count > 0 ? `확정 ${row.award_count}건` : "순위 보기"}
                        </TermLink>
                      </Td>
                    </tr>
                  );
                })}
                {regular.length === 0 && (
                  <EmptyRow colSpan={5}>
                    {locked ? "입력한 반이 없습니다." : "운영 중인 정규반이 없습니다."}
                  </EmptyRow>
                )}
              </tbody>
            </DataTable>
          </Section>

          {grammar.length > 0 && (
            <Section title="문법반" aside="Grammar 점수만 문법반 단위로 입력">
              <DataTable>
                <thead>
                  <tr>
                    <Th>반</Th>
                    <Th>학생이 있는 정규반</Th>
                    <Th className="text-right">학생</Th>
                    <Th className="pl-6">점수</Th>
                  </tr>
                </thead>
                <tbody>
                  {grammar.map((item) => {
                    const members = grammarCards.filter((card) => card.grammar_class_id === item.id);
                    return (
                      <tr key={item.id} className="hover:bg-muted/60">
                        <Td>
                          <TermLink href={`/report-cards/${exam.id}/${item.id}`}>
                            {item.name}
                          </TermLink>
                        </Td>
                        <Td className="text-muted-foreground">
                          {regular
                            .filter((row) => members.some((card) => card.class_id === row.id))
                            .map((row) => row.name)
                            .join(", ")}
                        </Td>
                        <Td className="text-right tabular-nums">{members.length}</Td>
                        <Td className="pl-6">
                          <InputStatus
                            missing={members.filter((card) => !card.scores.grammar).length}
                            students={members.length}
                          />
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </Section>
          )}
        </div>
      )}
    </>
  );
}
