import { AppWindow, ListTree } from "lucide-react";
import { useEffect, useState } from "react";

import { Bar } from "@/components/perf";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { formatSize } from "@/lib/format";
import { programs } from "@/lib/pc";
import { programIcon } from "@/lib/shortcuts";

const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function ProgramsWidget() {
  const { value, failed } = programs.use();
  const [by, setBy] = useState<"memory" | "cpu">("memory");
  const top = value && [...value].sort((a, b) => b[by] - a[by]).slice(0, 8);
  return (
    <Card className="h-full min-h-0">
      <CardHeader>
        <CardTitle>
          <TitleIcon icon={ListTree} />
          Ce qui tourne
        </CardTitle>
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
      <ul className="grid min-h-0 scroll-area gap-x-10 gap-y-3 @min-[560px]/tile:grid-cols-2">
        {top?.map((p) => (
          <li key={p.name} className="flex items-center gap-3">
            <ProgramIcon name={p.name} />
            <div className="min-w-0 flex-1">
              <p className="mb-1 flex justify-between gap-3">
                <span className="truncate">{p.name}</span>
                <span className="whitespace-nowrap text-foreground/80 tabular-nums">{by === "memory" ? formatSize(p.memory) : `${decimal.format(p.cpu)} %`}</span>
              </p>
              <Bar value={by === "cpu" ? p.cpu : (p.memory / top[0].memory) * 100} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** L'icône du programme. Un service de Windows n'en a pas : un dessin simple la remplace. */
function ProgramIcon({ name }: { name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void programIcon(name).then((found) => current && setUrl(found));
    return () => {
      current = false;
    };
  }, [name]);
  if (url) return <img src={url} alt="" draggable={false} className="size-7 shrink-0 object-contain" />;
  return <AppWindow aria-hidden strokeWidth={1.4} className="size-7 shrink-0 p-0.5 text-ring" />;
}
