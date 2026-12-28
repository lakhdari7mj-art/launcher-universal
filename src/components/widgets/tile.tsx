import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Un petit widget de l'accueil : une ligne de titre, puis l'essentiel. Sa hauteur vient de la grille. */
export function Tile({ Icon, tint, title, action, className, children }: { Icon: LucideIcon; tint?: string; title: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Card className={cn("h-full min-h-0 gap-2 p-4", className)}>
      <div className="flex h-7 shrink-0 items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-2 text-base">
          <Icon aria-hidden strokeWidth={1.75} className="size-4.5 shrink-0 text-(--accent-color)" style={tint ? { color: tint } : undefined} />
          <span className="truncate">{title}</span>
        </h2>
        {action}
      </div>
      {children}
    </Card>
  );
}
