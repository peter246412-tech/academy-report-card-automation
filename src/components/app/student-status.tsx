import { STUDENT_STATUS_LABELS, type StudentStatus } from "@/lib/config/school";
import { cn } from "@/lib/utils";

const TONES: Record<StudentStatus, string> = {
  enrolled: "text-foreground",
  paused: "rounded-sm bg-notice px-1.5 py-0.5 text-notice-foreground",
  withdrawn: "rounded-sm bg-muted px-1.5 py-0.5 text-foreground",
};

export function StudentStatusLabel({ status }: { status: StudentStatus }) {
  return <span className={cn("text-sm", TONES[status])}>{STUDENT_STATUS_LABELS[status]}</span>;
}
