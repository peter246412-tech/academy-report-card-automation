"use client";

import { ChevronDown, LogOut } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/actions";
import { STAFF_ROLE_LABELS } from "@/lib/config/staff";
import type { StaffRole } from "@/lib/auth/viewer";

export function UserMenu({ name, role }: { name: string; role: StaffRole }) {
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-11 md:h-8" disabled={pending}>
          <span className="max-w-32 truncate">{name}</span>
          <span className="font-normal text-muted-foreground max-sm:sr-only">
            {STAFF_ROLE_LABELS[role]}
          </span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          className="min-h-11 md:min-h-8"
          onSelect={() => startTransition(() => signOut())}
        >
          <LogOut aria-hidden />
          로그아웃
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
