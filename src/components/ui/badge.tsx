import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { valueLabel } from "@/shared/lib/valueLabels";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full shrink-0 items-center gap-1 rounded-full border px-2 py-px text-xs font-medium leading-5  transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 [&_svg]:size-3",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-secondary text-foreground",
        secondary:
          "border-border bg-secondary/60 text-muted-foreground",
        destructive:
          "border-destructive/50 bg-transparent text-destructive",
        outline: "border-border text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends
    React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

/** A badge that holds only a fixed data value shows it in Dutch. */
function Badge({ className, variant, children, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>{typeof children === "string" ? valueLabel(children) : children}</div>
  );
}

export { Badge, badgeVariants };
