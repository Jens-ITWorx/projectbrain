import React from "react";
import { Info } from "lucide-react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";

/**
 * Progressive disclosure for explanations: a small info marker whose text appears
 * on mouse hover, on keyboard focus and on a tap (touch has no hover, so a plain
 * tooltip would leave the text unreachable there). Screen readers get the text
 * directly, so nothing is lost when the explanation is no longer printed.
 */
export const InfoHint = ({ label = "Uitleg", children, className }: { label?: string; children: React.ReactNode; className?: string }) => {
  const [open, setOpen] = React.useState(false);
  const closeTimer = React.useRef<number | undefined>(undefined);
  const cancelClose = () => window.clearTimeout(closeTimer.current);
  const closeSoon = () => { cancelClose(); closeTimer.current = window.setTimeout(() => setOpen(false), 120); };
  React.useEffect(() => cancelClose, []);
  const descriptionId = React.useId();

  return (
    <>
      <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
        <PopoverPrimitive.Trigger asChild>
          <button
            type="button"
            aria-label={label}
            aria-describedby={descriptionId}
            className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md align-middle text-muted-foreground/60 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:text-foreground max-md:h-11 max-md:w-11", className)}
            onClick={(event) => event.stopPropagation()}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") { cancelClose(); setOpen(true); } }}
            onPointerLeave={(event) => { if (event.pointerType === "mouse") closeSoon(); }}
            onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setOpen(true); }}
            onBlur={closeSoon}
          >
            <Info size={13} aria-hidden="true" />
          </button>
        </PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            side="bottom"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onPointerEnter={cancelClose}
            onPointerLeave={(event) => { if (event.pointerType === "mouse") closeSoon(); }}
            className="pb-hint z-50 max-w-[min(22rem,calc(100vw-24px))] rounded-md border bg-popover px-3 py-2 text-[13px] font-normal leading-5 text-popover-foreground shadow-lg"
          >
            {children}
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
      <span id={descriptionId} className="sr-only">{children}</span>
    </>
  );
};
