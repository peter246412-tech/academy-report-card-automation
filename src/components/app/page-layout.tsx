import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TermLink } from "./term-link";

export function PageHeader({
  title,
  description,
  back,
  meta,
  actions,
}: {
  title: string;
  description?: string;
  back?: { href: string; label: string };
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-7 border-b pb-7">
      {back && (
        <TermLink href={back.href} className="mb-1 inline-flex min-h-10 items-center text-sm">
          ← {back.label}
        </TermLink>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-heading text-[1.75rem] leading-tight font-semibold tracking-tight md:text-[2.125rem]">
              {title}
            </h1>
            {meta}
          </div>
          {description && <p className="mt-2 text-base text-secondary-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
      </div>
    </header>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-xl border bg-card p-5 md:p-6", className)}>{children}</div>;
}

export function Section({
  title,
  aside,
  action,
  children,
}: {
  title: string;
  aside?: ReactNode;
  /** 제목 줄 오른쪽 끝에 놓는 저장·인쇄 버튼. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex items-baseline gap-2.5">
          <h2 id={id} className="font-heading text-xl font-semibold">
            {title}
          </h2>
          {aside && <span className="text-sm text-secondary-foreground tabular-nums">{aside}</span>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
