import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { DeleteDialog } from "@/components/app/delete-dialog";
import { MoreActions } from "@/components/app/more-actions";
import { PageHeader, Section } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { EXAM_KIND_LABELS, EXAM_KINDS } from "@/lib/config/report";
import { can } from "@/lib/config/staff";
import { listExamClasses, listExams, listReportCards } from "@/lib/data/reports";
import { listClasses } from "@/lib/data/school";
import { listTerms } from "@/lib/data/terms";
import { isBlankCard } from "@/lib/report-cards";
import { resolveTerm, termLabel } from "@/lib/terms";
import { cn } from "@/lib/utils";
import { deleteExam } from "./actions";
import { ExamDialog } from "./exam-dialog";
import { RestoreClass } from "./restore-class";

export const metadata: Metadata = { title: "성적표 작성" };

const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : null);

export default async function ReportCardsPage({ searchParams }: PageProps<"/report-cards">) {
  const [params, terms, role] = await Promise.all([searchParams, listTerms(), getRole()]);
  const term = resolveTerm(terms, text(params.term));
  if (!term)
    return (
      <PageHeader
        title="성적표 작성"
        description="아직 분기가 없습니다. 원장님이 홈에서 [분기 관리]를 눌러 새 분기를 열어 주세요."
      />
    );

  const locked = term.status === "locked";
  const canEdit = can(role, "grades") && !locked;
  const [exams, classes] = await Promise.all([listExams(term.id), listClasses()]);
  const exam = exams.find((item) => item.id === text(params.exam)) ?? exams.at(-1);
  const unusedKinds = EXAM_KINDS.filter((kind) => !exams.some((item) => item.kind === kind));
  const [cards, examClasses] = exam
    ? await Promise.all([listReportCards({ exam_id: exam.id }), listExamClasses(exam.id)])
    : [[], []];

  // 반 목록과 같은 순서로 보여준다.
  const rows = classes.flatMap((item) => examClasses.filter((row) => row.class_id === item.id));
  const regular = rows.filter((row) => !row.is_removed);
  const removed = rows.filter((row) => row.is_removed);
  const targets = cards.filter((card) => card.is_target);
  const grammar = classes.filter(
    (item) => item.kind === "grammar" && targets.some((card) => card.grammar_class_id === item.id),
  );
  const written = cards.filter((card) => !isBlankCard(card)).length;
  const name = exam && `${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]} 성적표`;

  return (
    <>
      <PageHeader
        title="성적표 작성"
        description="중간고사나 기말고사를 고르고 반 이름을 누르면 점수와 코멘트를 볼 수 있어요."
        actions={
          canEdit && (
            <>
              {exam && (
                <MoreActions>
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
                  <DeleteDialog
                    label="성적표 삭제"
                    size="lg"
                    title={`${name}를 삭제할까요?`}
                    onDelete={deleteExam.bind(null, exam.id)}
                    next={`/report-cards?term=${term.id}`}
                  >
                    {written > 0
                      ? `${name}를 삭제하면 점수·코멘트 ${written}명분이 함께 삭제됩니다. 확정한 시상도 지워집니다. `
                      : `${name}를 삭제합니다. 아직 입력한 점수나 코멘트는 없습니다. `}
                    학생과 반은 그대로 남습니다. 삭제하면 되돌릴 수 없습니다.
                  </DeleteDialog>
                </MoreActions>
              )}
              {unusedKinds.length > 0 && (
                <ExamDialog key={unusedKinds.join()} term={term} kinds={unusedKinds} />
              )}
            </>
          )
        }
      />
      {!can(role, "grades") && !locked && <ViewOnly permission="grades" what="성적표와 성적은" />}

      {exams.length > 0 && (
        <nav aria-label="중간·기말" className="mb-7 flex flex-wrap gap-2">
          {exams.map((item) => (
            <TermLink
              key={item.id}
              plain
              href={`/report-cards?exam=${item.id}`}
              aria-current={item.id === exam?.id ? "page" : undefined}
              className={cn(
                "flex h-11 items-center rounded-full border px-4 text-sm transition-colors md:h-10",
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
        <p className="rounded-xl border bg-card px-6 py-10 text-center">
          {locked
            ? "이 분기에는 성적표가 없습니다."
            : canEdit
              ? "아직 성적표가 없습니다. 오른쪽 위 [성적표 생성]을 누르고 중간고사나 기말고사를 고르면 재원생이 반별로 들어갑니다."
              : "아직 성적표가 없습니다. 선생님이 성적표를 생성하면 여기에 나옵니다."}
        </p>
      ) : (
        <div className="flex flex-col gap-9">
          <Section title="정규반" aside={`${regular.length}개`}>
            <DataTable>
              <thead>
                <tr>
                  <Th>반</Th>
                  <Th className="text-right">학생</Th>
                  <Th className="pl-10">점수를 넣은 학생</Th>
                  <Th>시상</Th>
                  <Th>성적표</Th>
                </tr>
              </thead>
              <tbody>
                {regular.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/60">
                    <Td>
                      <TermLink href={`/report-cards/${exam.id}/${row.class_id}`}>
                        {row.class_name_snapshot}
                      </TermLink>
                    </Td>
                    <Td className="text-right tabular-nums">{row.student_count}</Td>
                    <Td className="pl-10 tabular-nums">{row.entered_count}명</Td>
                    <Td>
                      <TermLink href={`/report-cards/${exam.id}/${row.class_id}/awards`}>
                        {row.award_count > 0 ? `확정 ${row.award_count}건` : "순위 보기"}
                      </TermLink>
                    </Td>
                    <Td>
                      <TermLink
                        href={`/report-cards/${exam.id}/${row.class_id}/print`}
                        aria-label={`${row.class_name_snapshot} 성적표 인쇄`}
                      >
                        인쇄 · PDF
                      </TermLink>
                    </Td>
                  </tr>
                ))}
                {regular.length === 0 && (
                  <EmptyRow colSpan={5}>
                    {locked
                      ? "입력한 반이 없습니다."
                      : "정규반에 다니는 재원생이 없습니다. [학생관리]에서 학생을 등록하고 반을 정하면 저절로 들어옵니다."}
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
                    <Th className="pl-10">점수를 넣은 학생</Th>
                  </tr>
                </thead>
                <tbody>
                  {grammar.map((item) => {
                    const members = targets.filter((card) => card.grammar_class_id === item.id);
                    return (
                      <tr key={item.id} className="hover:bg-muted/60">
                        <Td>
                          <TermLink href={`/report-cards/${exam.id}/${item.id}`}>
                            {item.name}
                          </TermLink>
                        </Td>
                        <Td className="whitespace-normal">
                          {regular
                            .filter((row) => members.some((card) => card.class_id === row.class_id))
                            .map((row) => row.class_name_snapshot)
                            .join(", ")}
                        </Td>
                        <Td className="text-right tabular-nums">{members.length}</Td>
                        <Td className="pl-10 tabular-nums">
                          {members.filter((card) => card.scores.grammar).length}명
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </Section>
          )}

          {removed.length > 0 && canEdit && (
            <Section title="성적표를 삭제한 반" aside={`${removed.length}개`}>
              <ul className="rounded-xl border bg-card px-5">
                {removed.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft py-2.5 last:border-0"
                  >
                    <span className="font-medium">{row.class_name_snapshot}</span>
                    <RestoreClass
                      examId={exam.id}
                      classId={row.class_id}
                      name={row.class_name_snapshot}
                    />
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm">
                다시 만들면 지금 재원생으로 빈 성적표가 생깁니다. 삭제한 점수는 돌아오지 않습니다.
              </p>
            </Section>
          )}
        </div>
      )}
    </>
  );
}
