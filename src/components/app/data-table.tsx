import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** 업무 화면 공용 표. 좁은 화면에서는 표 안에서만 가로로 움직인다. */
export function DataTable({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="relative overflow-x-auto rounded-xl border bg-card">
      <table className={cn("w-full text-sm whitespace-nowrap", className)} {...props} />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "h-10 px-4 text-left text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  // 표 안의 링크는 글자보다 넓게 눌리도록 줄 높이만큼 키운다.
  return (
    <td
      className={cn(
        "h-12 border-t px-4 [&>a]:inline-flex [&>a]:h-11 [&>a]:min-w-11 [&>a]:items-center",
        className,
      )}
      {...props}
    />
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <Td colSpan={colSpan} className="h-20 whitespace-normal text-muted-foreground">
        {children}
      </Td>
    </tr>
  );
}
