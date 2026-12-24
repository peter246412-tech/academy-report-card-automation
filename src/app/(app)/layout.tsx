import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Sidebar } from "@/components/app/sidebar";
import { TermBar } from "@/components/app/term-bar";
import { getViewer } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listStaffRequests } from "@/lib/data/settings";
import { listTerms } from "@/lib/data/terms";
import { formatLongDate, todayInSeoul } from "@/lib/dates";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  await connection();
  const viewer = await getViewer();
  if (viewer.kind === "anonymous") redirect("/login");
  if (viewer.kind === "unapproved") redirect("/not-approved");

  const [terms, requests] = await Promise.all([
    listTerms(),
    can(viewer.role, "staff") ? listStaffRequests() : [],
  ]);

  return (
    <div className="min-h-dvh md:flex print:block print:min-h-0">
      <a
        href="#main"
        className="sr-only z-50 print:hidden rounded-md bg-card px-3 py-2 text-sm text-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        본문으로 건너뛰기
      </a>
      <Sidebar name={viewer.name} role={viewer.role} waiting={requests.length} />
      <main
        id="main"
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 py-6 outline-none md:px-8 md:py-10 xl:px-14 print:p-0"
      >
        <div className="max-w-[1180px] print:max-w-none">
          <TermBar
            terms={terms}
            today={todayInSeoul()}
            todayLabel={formatLongDate(new Date())}
            canManage={can(viewer.role, "terms")}
          />
          {children}
        </div>
      </main>
    </div>
  );
}
