import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { PageHeader, Section } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listSentences } from "@/lib/data/writing";
import { cn } from "@/lib/utils";
import { sentenceIssues, UNIT_SIZE } from "@/lib/writing/sentences";
import { sortUnits } from "@/lib/writing/units";
import { DeleteSentence, ExcludeButton, SentenceDialog } from "./sentence-dialog";
import { UnitPicker } from "./unit-picker";

export const metadata: Metadata = { title: "문장 은행" };

export default async function SentencesPage({
  searchParams,
}: PageProps<"/exam-papers/writing/sentences">) {
  const [{ unit: requested }, role, sentences] = await Promise.all([
    searchParams,
    getRole(),
    listSentences(),
  ]);
  const editable = can(role, "papers");
  const units = sortUnits(sentences.map((item) => item.unit));
  const excluded = sentences.filter((item) => item.excluded);
  const onlyExcluded = requested === "excluded";
  const unit = units.find((item) => item === requested) ?? units[0];
  const shown = onlyExcluded ? excluded : sentences.filter((item) => item.unit === unit);
  const usable = shown.filter((item) => !item.excluded).length;

  return (
    <>
      <PageHeader
        title="문장 은행"
        description="Writing 시험지에 낼 한국어 문제와 영어 정답입니다. 고쳐도 이미 만든 시험지는 바뀌지 않습니다."
        back={{ href: "/exam-papers/writing", label: "Writing 시험지" }}
        actions={
          editable && (
            <>
              <TermLink
                plain
                href="/exam-papers/writing/sentences/import"
                className={buttonVariants({
                  variant: sentences.length > 0 ? "outline" : "default",
                  size: "lg",
                })}
              >
                파일에서 가져오기
              </TermLink>
              {sentences.length > 0 && (
                <SentenceDialog key={unit} unit={onlyExcluded ? "" : unit} units={units} />
              )}
            </>
          )
        }
      />
      {!editable && <ViewOnly permission="papers" what="문장은" />}
      {sentences.length === 0 ? (
        <p className="rounded-xl border bg-card px-6 py-10 text-center">
          아직 문장이 없습니다. 오른쪽 위 [파일에서 가져오기]로 Alpha 문장 파일을 넣어 주세요.
        </p>
      ) : (
        <Section
          title={onlyExcluded ? "출제에서 뺀 문장" : `${unit} 단원`}
          aside={`${shown.length}문장`}
          action={
            <UnitPicker
              value={onlyExcluded ? "excluded" : unit}
              units={units.map((item) => {
                const all = sentences.filter((sentence) => sentence.unit === item);
                return {
                  unit: item,
                  count: all.length,
                  excluded: all.filter((sentence) => sentence.excluded).length,
                };
              })}
              excluded={excluded.length}
            />
          }
        >
          {!onlyExcluded && usable < UNIT_SIZE && (
            <p className="mb-4 rounded-lg bg-notice px-4 py-3 text-sm text-notice-foreground">
              낼 수 있는 문장이 {usable}개라서, 범위가 {unit} 하나뿐인 학생은 출제할 수 없습니다. 그
              학생에게는 이 단원의 {UNIT_SIZE}문장이 모두 필요합니다. 아래에서 [출제에 넣기]를
              누르거나 문장을 추가해 주세요.
            </p>
          )}
          <DataTable>
            <thead>
              <tr>
                <Th className="w-16">{onlyExcluded ? "단원" : "번호"}</Th>
                <Th>한국어 문제</Th>
                <Th>영어 정답</Th>
                <Th>
                  <span className="sr-only">할 일</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((sentence) => {
                const issues = sentenceIssues(sentence);
                return (
                  <tr key={sentence.id} className={cn(sentence.excluded && "bg-muted")}>
                    <Td className="tabular-nums">
                      {onlyExcluded ? `${sentence.unit} (${sentence.sort_no})` : sentence.sort_no}
                    </Td>
                    <Td className="min-w-64 py-2 text-base whitespace-normal">
                      {sentence.korean}
                      {sentence.excluded && (
                        <span className="ml-2 rounded-sm bg-notice px-1.5 py-0.5 text-sm font-medium whitespace-nowrap text-notice-foreground">
                          출제 제외
                        </span>
                      )}
                    </Td>
                    <Td className="min-w-64 py-2 text-base whitespace-normal">
                      {sentence.english}
                      {issues.length > 0 && (
                        <p className="text-sm text-notice-foreground">{issues.join(" · ")}</p>
                      )}
                    </Td>
                    <Td>
                      {editable && (
                        <div className="flex justify-end gap-2">
                          <ExcludeButton sentence={sentence} />
                          <SentenceDialog
                            key={sentence.updated_at}
                            sentence={sentence}
                            unit={sentence.unit}
                            units={units}
                          />
                          <DeleteSentence
                            sentence={sentence}
                            short={!sentence.excluded && usable <= UNIT_SIZE}
                          />
                        </div>
                      )}
                    </Td>
                  </tr>
                );
              })}
              {shown.length === 0 && <EmptyRow colSpan={4}>출제에서 뺀 문장이 없습니다.</EmptyRow>}
            </tbody>
          </DataTable>
        </Section>
      )}
    </>
  );
}
