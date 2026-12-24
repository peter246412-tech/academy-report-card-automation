import type { ComponentProps } from "react";

export function FileInput(props: Omit<ComponentProps<"input">, "type" | "className">) {
  return (
    <input
      type="file"
      className="h-11 w-full max-w-md rounded-lg border border-input bg-card p-1.5 text-sm file:mr-3 file:h-full file:rounded-md file:border file:border-input file:bg-background file:px-3 file:font-medium disabled:opacity-60"
      {...props}
    />
  );
}

/** 읽는 중이거나 다 읽은 결과. */
export function ReadStatus({ progress, done }: { progress: string | null; done: string | null }) {
  return (
    <p
      role="status"
      className="w-fit rounded-md bg-success px-3 py-2 text-sm font-medium text-success-foreground tabular-nums empty:hidden"
    >
      {progress ?? done}
    </p>
  );
}
