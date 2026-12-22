import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "교재관리" };

export default function TextbooksPage() {
  return <UpcomingPage title="교재관리" features={["교재 등록과 파일 보관", "교재별 단원 관리"]} />;
}
