/* eslint-disable @next/next/no-img-element -- 인쇄할 때 바로 준비되어 있어야 하고, DB의 data URL도 쓴다. */
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { Paper, PaperStack, PrintHelp } from "@/components/print/paper";
import { AWARD_CRITERIA, AWARD_LABELS, EXAM_KIND_LABELS } from "@/lib/config/report";
import { gradeLabel } from "@/lib/config/school";
import { listAwards, listReportCards } from "@/lib/data/reports";
import { getOutputSettings, listOutputImages } from "@/lib/data/settings";
import { formatFullDate } from "@/lib/dates";
import { termLabel } from "@/lib/terms";
import { loadExamClass } from "../../load";
import { PrintButton } from "./print-button";
import "./certificate.css";

export const metadata: Metadata = { title: { absolute: "상장" } };

const DEFAULT_TITLE = "상장";
const DEFAULT_BODY =
  "위 학생은 성실한 자세로 학습에 임하여\n우수한 성적을 거두었기에\n이 상장을 수여합니다.";

export default async function CertificatesPage({
  params,
  searchParams,
}: PageProps<"/report-cards/[examId]/[classId]/awards/print">) {
  const { examId, classId } = await params;
  const path = `/report-cards/${examId}/${classId}/awards`;
  const { exam, item, term } = await loadExamClass(
    { examId, classId },
    (await searchParams).term,
    `${path}/print`,
  );
  const [awards, cards, { value: settings }, images] = await Promise.all([
    listAwards(exam.id, item.id),
    listReportCards({ exam_id: exam.id, class_id: item.id }),
    getOutputSettings(),
    listOutputImages(),
  ]);
  const cardOf = new Map(cards.map((card) => [card.student_id, card]));
  const winners = AWARD_CRITERIA.flatMap((criteria) =>
    awards
      .filter((award) => award.criteria === criteria)
      .flatMap((award) =>
        award.result
          .filter((rank) => rank.rank <= award.top_n)
          .map((rank) => ({ ...rank, award, card: cardOf.get(rank.student_id) })),
      ),
  );

  return (
    <>
      <div className="mb-9 print:hidden">
        <PageHeader
          title={`${cards[0]?.class_name_snapshot ?? item.name} 상장 인쇄`}
          description={`${termLabel(term)} ${EXAM_KIND_LABELS[exam.kind]} · 확정한 시상 명단으로 한 명에 한 장씩 만듭니다.`}
          back={{ href: path, label: "시상" }}
          actions={winners.length > 0 && <PrintButton count={winners.length} />}
        />
        {winners.length === 0 ? (
          <p className="rounded-xl border bg-card px-6 py-10 text-center">
            아직 확정한 시상이 없습니다. <TermLink href={path}>시상</TermLink> 화면에서 [시상
            확정하기]를 먼저 눌러 주세요.
          </p>
        ) : (
          <>
            {!settings.awardBody && (
              <p className="rounded-lg bg-notice px-3 py-2 text-sm text-notice-foreground">
                상장 본문을 아직 정하지 않아 기본 문장으로 인쇄합니다. 원장님이 [설정]의 [출력]에서
                바꿀 수 있습니다.
              </p>
            )}
            <PrintHelp size={settings.paper} />
          </>
        )}
      </div>
      {winners.length > 0 && (
        <PaperStack size={settings.paper}>
          {winners.map(({ student_id, name, rank, award, card }) => (
            <Paper
              key={`${award.id}|${student_id}`}
              id={`${award.id}|${student_id}`}
              size={settings.paper}
              label={`${name} ${AWARD_LABELS[award.criteria]} 상장`}
            >
              <div className="certificate">
                <div className="certificate-frame">
                  <img
                    src={images.logo ?? "/report-logo.png"}
                    alt="World Prep"
                    className="h-16 w-64 object-contain"
                  />
                  <div className="certificate-title">{settings.awardTitle || DEFAULT_TITLE}</div>
                  <div className="certificate-award">
                    {AWARD_LABELS[award.criteria]} {rank}위
                  </div>
                  <div className="certificate-name">{name}</div>
                  <div className="certificate-class">
                    {[card?.class_name_snapshot, gradeLabel(card?.school_grade_snapshot ?? null)]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  <div className="certificate-body">{settings.awardBody || DEFAULT_BODY}</div>
                  <div className="certificate-date">{formatFullDate(award.confirmed_at)}</div>
                  <div className="certificate-school">
                    {settings.schoolName}
                    {images.seal && <img src={images.seal} alt="직인" />}
                  </div>
                </div>
              </div>
            </Paper>
          ))}
        </PaperStack>
      )}
    </>
  );
}
