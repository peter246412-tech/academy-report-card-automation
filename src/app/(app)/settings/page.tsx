import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "시스템 설정" };

export default function SettingsPage() {
  return (
    <UpcomingPage
      title="시스템 설정"
      features={["분기 열기와 잠금", "레벨 순서, 요일·시간 선택지", "AI 모델 선택"]}
    />
  );
}
