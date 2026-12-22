import type { ComponentProps } from "react";
import { NativeSelect } from "@/components/ui/native-select";
import type { ClassRow } from "@/lib/classes";
import type { ClassKind } from "@/lib/config/school";

export function ClassSelect({
  classes,
  kind,
  emptyLabel = "배정 안 함",
  ...props
}: ComponentProps<typeof NativeSelect> & {
  classes: ClassRow[];
  kind: ClassKind;
  emptyLabel?: string;
}) {
  return (
    <NativeSelect className="w-full" {...props}>
      <option value="">{emptyLabel}</option>
      {classes
        .filter((item) => item.kind === kind && item.is_active)
        .map((item) => (
          <option key={item.id} value={item.id}>
            {[item.name, item.days, item.time_slot].filter(Boolean).join(" · ")}
          </option>
        ))}
    </NativeSelect>
  );
}
