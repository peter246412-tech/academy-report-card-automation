import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "홈" };

export default function HomePage() {
  return <UpcomingPage title="홈" features={["재원생과 반 현황", "이번 분기 할 일", "성적 입력 진행률"]} />;
}
