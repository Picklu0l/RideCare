import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-slate-100 text-slate-700",
        teal: "bg-teal-50 text-teal-800 border border-teal-200/80",
        emerald: "bg-emerald-50 text-emerald-800 border border-emerald-200/80",
        amber: "bg-amber-50 text-amber-800 border border-amber-200/80",
        rose: "bg-rose-50 text-rose-800 border border-rose-200/80",
        indigo: "bg-indigo-50 text-indigo-800 border border-indigo-200/80",
        slate: "bg-slate-100 text-slate-700 border border-slate-200",
        outline: "border border-slate-200 text-slate-700 bg-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
