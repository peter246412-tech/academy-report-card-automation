import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LockedTermBanner } from "@/components/app/locked-term-banner";
import { Sidebar } from "@/components/app/sidebar";
import { TopBar } from "@/components/app/top-bar";
import { getViewer } from "@/lib/auth/viewer";
import { listTerms } from "@/lib/data/terms";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  await connection();
  const viewer = await getViewer();
  if (viewer.kind === "anonymous") redirect("/login");
  if (viewer.kind === "unapproved") redirect("/not-approved");

  const terms = await listTerms();

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        본문으로 건너뛰기
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar terms={terms} name={viewer.name} role={viewer.role} />
        <LockedTermBanner terms={terms} />
        <main id="main" tabIndex={-1} className="flex-1 px-4 py-6 outline-none md:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
