import { useState } from "react";

import { Bar } from "@/components/perf";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { formatSize } from "@/lib/format";
import { programs } from "@/lib/pc";

const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function ProgramsWidget() {
  const { value, failed } = programs.use();
  const [by, setBy] = useState<"memory" | "cpu">("memory");
  const top = value && [...value].sort((a, b) => b[by] - a[by]).slice(0, 5);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ce qui tourne</CardTitle>
        <Segmented
          label="Trier par"
          value={by}
          onChange={setBy}
          options={[
            ["memory", "Mémoire"],
            ["cpu", "Processeur"],
          ]}
        />
      </CardHeader>
      {!top && !failed && <Skeleton className="h-50 bg-secondary" />}
      {failed && <p className="text-destructive">La liste des programmes n’a pas pu être lue.</p>}
      <ul className="flex flex-col gap-3">
        {top?.map((p) => (
          <li key={p.name}>
            <p className="mb-1 flex justify-between gap-3">
              <span className="truncate">{p.name}</span>
              <span className="whitespace-nowrap text-foreground/80 tabular-nums">{by === "memory" ? formatSize(p.memory) : `${decimal.format(p.cpu)} %`}</span>
            </p>
            <Bar value={by === "cpu" ? p.cpu : (p.memory / top[0].memory) * 100} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
