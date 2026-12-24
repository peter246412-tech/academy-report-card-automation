import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { PageHeader, Section } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listTerms } from "@/lib/data/terms";
import { listSentences, listWritingTests } from "@/lib/data/writing";
import { formatDateTime } from "@/lib/dates";
import { resolveTerm } from "@/lib/terms";
import { AreaTabs } from "../area-tabs";

export const metadata: Metadata = { title: "Writing 시험지" };

export default async function WritingTestsPage({
  searchParams,
}: PageProps<"/exam-papers/writing">) {
  const [{ term: requested }, terms, role, sentences] = await Promise.all([
    searchParams,
    listTerms(),
    getRole(),
    listSentences(),
  ]);
  const term = resolveTerm(terms, typeof requested === "string" ? requested : null);
  const tests = term ? await listWritingTests(term.id) : [];
  const editable = can(role, "papers") && term?.status === "open";
  const ready = sentences.length > 0;

  return (
    <>
      <PageHeader
        title="시험지 만들기"
        description="Writing은 문장 은행에서 학생마다 25문항을 뽑아 시험지와 채점지를 만듭니다."
        actions={
          <>
            <TermLink
              plain
              href="/exam-papers/writing/sentences"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              문장 은행
            </TermLink>
            {editable && ready && (
              <TermLink
                plain
                href="/exam-papers/writing/new"
                className={buttonVariants({ size: "lg" })}
              >
                새 시험지 만들기
              </TermLink>
            )}
          </>
        }
      />
      <AreaTabs current="writing" />
      {!can(role, "papers") && <ViewOnly permission="papers" what="시험지는" />}
      {!ready && (
        <p className="mb-7 rounded-lg bg-notice px-4 py-3 text-notice-foreground">
          문장 은행이 비어 있어 아직 출제할 수 없습니다. [문장 은행]에서 Alpha 문장 파일을 먼저
          가져와 주세요.
        </p>
      )}
      <Section title="만든 시험지" aside={`${tests.length}개`}>
        <DataTable>
          <thead>
            <tr>
              <Th>시험명</Th>
              <Th className="text-right">반</Th>
              <Th className="text-right">학생</Th>
              <Th className="pl-6">출제</Th>
              <Th>만든 때</Th>
            </tr>
          </thead>
          <tbody>
            {tests.map((test) => (
              <tr key={test.id} className="hover:bg-muted/60">
                <Td>
                  <TermLink href={`/exam-papers/writing/${test.id}`}>{test.title}</TermLink>
                </Td>
                <Td className="text-right tabular-nums">{test.class_count}</Td>
                <Td className="text-right tabular-nums">{test.student_count}</Td>
                <Td className="pl-6">
                  {test.undrawn_count > 0 ? (
                    <span className="rounded-sm bg-notice px-1.5 py-0.5 text-notice-foreground">
                      못 한 학생 {test.undrawn_count}명
                    </span>
                  ) : (
                    <span className="rounded-sm bg-success px-1.5 py-0.5 text-success-foreground">
                      모두 출제함
                    </span>
                  )}
                </Td>
                <Td className="tabular-nums">{formatDateTime(test.created_at)}</Td>
              </tr>
            ))}
            {tests.length === 0 && (
              <EmptyRow colSpan={5}>
                {editable && ready
                  ? "아직 만든 시험지가 없습니다. 오른쪽 위 [새 시험지 만들기]를 눌러 시작하세요."
                  : "이 분기에 만든 시험지가 없습니다."}
              </EmptyRow>
            )}
          </tbody>
        </DataTable>
      </Section>
    </>
  );
}
