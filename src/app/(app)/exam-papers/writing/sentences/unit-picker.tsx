"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { NativeSelect } from "@/components/ui/native-select";

export function UnitPicker({
  value,
  units,
  excluded,
}: {
  value: string;
  units: { unit: string; count: number; excluded: number }[];
  excluded: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      볼 단원
      <NativeSelect
        value={value}
        disabled={pending}
        onChange={(event) => {
          const params = new URLSearchParams(search);
          params.set("unit", event.target.value);
          start(() => router.replace(`${pathname}?${params}`, { scroll: false }));
        }}
        className="w-60"
      >
        <option value="excluded">출제에서 뺀 문장 모두 ({excluded})</option>
        {units.map((item) => (
          <option key={item.unit} value={item.unit}>
            {item.unit} ({item.count}문장{item.excluded > 0 && `, 제외 ${item.excluded}`})
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
