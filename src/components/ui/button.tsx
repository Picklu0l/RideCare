import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none active:scale-[0.98]",
  {
    variants: {
      variant: {
        default: "bg-brand text-white shadow-soft hover:bg-brand-hover",
        accent: "bg-accent text-ink shadow-soft hover:brightness-95",
        secondary: "bg-brand-soft text-brand hover:bg-[#e1def5]",
        outline: "border border-line-strong bg-surface text-ink hover:bg-surface-2 hover:border-faint",
        ghost: "text-muted hover:bg-ink/5 hover:text-ink",
        destructive: "bg-rose-50 text-rose-700 hover:bg-rose-100",
        whatsapp: "bg-emerald-600 text-white shadow-soft hover:bg-emerald-700",
      },
      size: {
        default: "h-10 px-4 pointer-coarse:h-11",
        sm: "h-9 px-3.5 text-[13px] pointer-coarse:h-11",
        lg: "h-12 px-6 text-[15px]",
        icon: "h-10 w-10 pointer-coarse:h-11 pointer-coarse:w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { buttonVariants };
