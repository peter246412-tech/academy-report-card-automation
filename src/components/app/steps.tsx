import { cn } from "@/lib/utils";

/** 여러 단계를 거치는 작업에서 지금 어디인지 보여준다. current는 1부터 센다. */
export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="진행 단계" className="mb-7 flex flex-wrap gap-x-6 gap-y-2">
      {steps.map((label, index) => {
        const active = index + 1 === current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className={cn(
              "flex items-center gap-2.5 border-b-2 pb-2",
              active ? "border-gold font-semibold" : "border-transparent text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full border text-sm tabular-nums",
                active && "border-primary bg-primary text-primary-foreground",
              )}
            >
              {index + 1}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
