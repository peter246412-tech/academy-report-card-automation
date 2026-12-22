import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TermLink } from "./term-link";

export function PageHeader({
  title,
  back,
  meta,
  actions,
}: {
  title: string;
  back?: { href: string; label: string };
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 border-b pb-5">
      {back && (
        <TermLink href={back.href} className="mb-1 inline-block text-sm">
          {back.label}
        </TermLink>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="font-heading text-[1.75rem] leading-tight font-semibold">{title}</h1>
        {meta}
        {actions && <div className="flex flex-wrap gap-2 sm:ml-auto">{actions}</div>}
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
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex items-baseline gap-2">
        <h2 id={id} className="font-heading text-lg font-semibold">
          {title}
        </h2>
        {aside && <span className="text-sm text-muted-foreground tabular-nums">{aside}</span>}
      </div>
      {children}
    </section>
  );
}
