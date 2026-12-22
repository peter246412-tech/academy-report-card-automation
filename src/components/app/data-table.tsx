import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** 업무 화면 공용 표. 좁은 화면에서는 표 안에서만 가로로 움직인다. */
export function DataTable({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="relative overflow-x-auto border-y">
      <table className={cn("w-full text-sm whitespace-nowrap", className)} {...props} />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "h-9 bg-muted px-3 text-left text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("h-10 border-t px-3", className)} {...props} />;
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
