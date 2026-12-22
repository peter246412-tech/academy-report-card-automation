import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "출력설정" };

export default function OutputSettingsPage() {
  return (
    <UpcomingPage
      title="출력설정"
      features={["시험 회차별 성적표 제목과 출력월", "로고와 파일명 규칙", "학습계획표 템플릿"]}
    />
  );
}
