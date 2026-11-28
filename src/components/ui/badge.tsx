import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap ring-1 ring-inset",
  {
    variants: {
      variant: {
        default: "bg-ink/5 text-ink-2 ring-ink/10",
        indigo: "bg-brand-soft text-brand ring-brand/15",
        emerald: "bg-emerald-50 text-emerald-800 ring-emerald-600/15",
        amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
        rose: "bg-rose-50 text-rose-700 ring-rose-600/15",
        sky: "bg-sky-50 text-sky-800 ring-sky-600/15",
        violet: "bg-violet-50 text-violet-800 ring-violet-600/15",
        slate: "bg-ink/5 text-muted ring-ink/10",
        outline: "bg-surface text-ink-2 ring-line-strong",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
