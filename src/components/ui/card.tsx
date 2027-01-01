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

/** L'icône encadrée devant le titre d'un widget, teintée par l'univers actif. */
function TitleIcon({ icon: Icon, tint }: { icon: LucideIcon; tint?: string }) {
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-[rgb(var(--accent-rgb)/0.13)] text-(--accent-color) ring-1 ring-inset ring-[rgb(var(--accent-rgb)/0.22)]"
      style={tint ? { color: tint, backgroundColor: `color-mix(in srgb, ${tint} 14%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${tint} 24%, transparent)` } : undefined}
    >
      <Icon strokeWidth={1.75} className="size-4.5" />
    </span>
  );
}

export { Card, CardHeader, CardTitle, TitleIcon };
