import type { EvidenceStatus } from "@/lib/evidence";
import { cn } from "@/lib/cn";

const CLASS: Record<EvidenceStatus, string> = {
  PLANNED: "status-planned",
  IMPLEMENTED: "status-implemented",
  "LOCALLY TESTED": "status-tested",
  "MULTI-NODE VERIFIED": "status-multi",
  "INDEPENDENTLY REVIEWED": "status-reviewed",
};

export function StatusChip({ status, className }: { status: EvidenceStatus; className?: string }) {
  return <span className={cn("status", CLASS[status], className)}>{status}</span>;
}
