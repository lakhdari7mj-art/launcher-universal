import type { LucideIcon } from "lucide-react";
import * as React from "react";

import { MagicCard } from "@/components/effects/magic-card";
import { cn } from "@/lib/utils";

function Card({ className, ...props }: React.ComponentProps<typeof MagicCard>) {
  return (
    <MagicCard
      data-slot="card"
      className={cn("glass flex min-w-0 flex-col gap-3.5 rounded-2xl p-6 text-card-foreground", className)}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex min-h-11 flex-wrap items-center justify-between gap-3", className)}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="card-title" className={cn("flex items-center gap-3 text-lg", className)} {...props} />;
}

/** Le dessin fin devant le titre d'un widget. */
function TitleIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon aria-hidden strokeWidth={1.5} className="size-5.5 shrink-0 text-ring" />;
}

export { Card, CardHeader, CardTitle, TitleIcon };
