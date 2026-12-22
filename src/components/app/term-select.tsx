"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { resolveTerm, termLabel, type Term } from "@/lib/terms";

export function TermSelect({ terms }: { terms: Term[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selected = resolveTerm(terms, searchParams.get("term"));

  if (!selected) {
    return <p className="text-sm text-muted-foreground">등록된 분기가 없습니다</p>;
  }

  function changeTerm(termId: string) {
    const params = new URLSearchParams(searchParams);
    params.set("term", termId);
    router.push(`${pathname}?${params}`);
  }

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">분기</span>
      <NativeSelect
        value={selected.id}
        onChange={(event) => changeTerm(event.target.value)}
        className="w-48"
      >
        {terms.map((term) => (
          <option key={term.id} value={term.id}>
            {termLabel(term)}
            {term.status === "locked" ? " (잠김)" : ""}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
