import type { Loan } from "@/types/ridecare";
import { loanPercentPaid, loanProgressLabel } from "@/lib/loan";
import { cn } from "@/lib/utils";

export function LoanProgress({
  loan,
  className,
  showPaidCount = true,
}: {
  loan: Pick<Loan, "emis_paid" | "tenure_months" | "status">;
  className?: string;
  showPaidCount?: boolean;
}) {
  const percent = loan.status === "closed" ? 100 : loanPercentPaid(loan);
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-bold tabular-nums text-ink">{loanProgressLabel(loan)}</span>
        {showPaidCount && loan.status === "active" && (
          <span className="tabular-nums text-muted">{loan.emis_paid} paid</span>
        )}
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={loan.tenure_months}
        aria-valuenow={loan.emis_paid}
        aria-label={loanProgressLabel(loan)}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width]",
            loan.status === "closed" ? "bg-emerald-500" : "bg-accent"
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
