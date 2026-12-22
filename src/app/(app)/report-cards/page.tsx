import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "성적표 작성" };

export default function ReportCardsPage() {
  return (
    <UpcomingPage
      title="성적표 작성"
      features={["점수와 코멘트 입력", "출력 점검과 성적표 인쇄", "정규반별 시상"]}
    />
  );
}
