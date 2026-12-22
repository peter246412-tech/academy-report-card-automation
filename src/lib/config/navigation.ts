import {
  BookOpen,
  CalendarDays,
  FileText,
  GraduationCap,
  House,
  Printer,
  School,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** 선택한 분기의 데이터를 다루는 화면. 잠긴 분기 안내를 표시한다. */
  termScoped: boolean;
};

export const NAV_GROUPS: readonly (readonly NavItem[])[] = [
  [{ href: "/", label: "홈", icon: House, termScoped: true }],
  [
    { href: "/students", label: "학생관리", icon: Users, termScoped: false },
    { href: "/classes", label: "반관리", icon: School, termScoped: false },
    { href: "/textbooks", label: "교재관리", icon: BookOpen, termScoped: false },
  ],
  [
    { href: "/report-cards", label: "성적표 작성", icon: GraduationCap, termScoped: true },
    { href: "/lesson-plans", label: "학습계획표", icon: CalendarDays, termScoped: true },
    { href: "/exam-papers", label: "시험지 만들기", icon: FileText, termScoped: true },
  ],
  [
    { href: "/output-settings", label: "출력설정", icon: Printer, termScoped: false },
    { href: "/settings", label: "시스템 설정", icon: Settings, termScoped: false },
  ],
];

export function findNavItem(pathname: string): NavItem | undefined {
  return NAV_GROUPS.flat().find((item) =>
    item.href === "/"
      ? pathname === "/"
      : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}
