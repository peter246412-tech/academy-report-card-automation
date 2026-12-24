import { Tabs } from "@/components/app/tabs";

/** 시험지 만들기의 영역. Writing은 학생마다 출제하고, Reading·Grammar는 교재별 보관함을 쓴다. */
export function AreaTabs({ current }: { current: "writing" | "library" }) {
  return (
    <Tabs
      label="영역"
      tabs={[
        { href: "/exam-papers/writing", label: "Writing", current: current === "writing" },
        {
          href: "/exam-papers/library",
          label: "Reading · Grammar",
          current: current === "library",
        },
      ]}
    />
  );
}
