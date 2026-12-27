import { useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { ConnectGmail } from "@/components/connect-gmail";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { openLink } from "@/lib/deals";
import { formatMailDate } from "@/lib/format";
import type { MailState } from "@/lib/mails";
import { cn } from "@/lib/utils";

type Filter = "all" | "unread" | "todo";

export function MailsTab({ mail, selected, onSelect }: { mail: MailState; selected: string | null; onSelect: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const { inbox, summaries, ai } = mail;

  if (!inbox) return <><h1 className="text-[38px]">Mails</h1><Skeleton className="h-96" /></>;
  if (!inbox.gmail)
    return (
      <>
        <h1 className="text-[38px]">Mails</h1>
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte Gmail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">
            Tes mails des deux dernières semaines s’afficheront ici, chacun avec un résumé écrit par l’IA sur ton PC.
          </p>
          <ConnectGmail connect={mail.connect} />
        </Card>
      </>
    );

  const mails = inbox.mails.filter((m) => filter === "all" || (filter === "unread" ? m.unread : summaries[m.id]?.action));
  const open = mails.find((m) => m.id === selected) ?? mails[0];
  const summary = open && summaries[open.id];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[38px]">Mails</h1>
        <ToggleGroup type="single" aria-label="Mails à afficher" value={filter} onValueChange={(v) => v && setFilter(v as Filter)}>
          <ToggleGroupItem value="all">Tous</ToggleGroupItem>
          <ToggleGroupItem value="unread">Non lus</ToggleGroupItem>
          <ToggleGroupItem value="todo">À faire</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {inbox.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-destructive">
          {inbox.error}
          <Button variant="secondary" onClick={() => void mail.refresh()}>Réessayer</Button>
        </div>
      )}
      {open ? (
        <div className="flex flex-wrap items-start gap-6">
          <section aria-label="Liste des mails" className="flex max-h-[calc(100vh-13rem)] min-h-80 min-w-0 flex-[1_1_380px] flex-col gap-1 overflow-y-auto rounded-xl bg-card p-2.5">
            {mails.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={m === open}
                onClick={() => onSelect(m.id)}
                className={cn(
                  "shrink-0 cursor-pointer rounded-lg px-4 py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset",
                  m === open ? "bg-accent" : "hover:bg-secondary",
                )}
              >
                <span className="flex items-center gap-2">
                  {m.unread && <span role="img" aria-label="Non lu" className="size-2.5 shrink-0 rounded-full bg-primary" />}
                  <strong className="min-w-0 flex-1 truncate font-heading text-lg font-semibold">{m.from}</strong>
                  <span className="text-sm whitespace-nowrap text-[#b9d3d2]">{formatMailDate(m.date)}</span>
                </span>
                <span className="block truncate text-[#d3e4e2]">{m.subject}</span>
              </button>
            ))}
          </section>
          <article className="flex min-w-0 flex-[2_1_460px] flex-col gap-5 rounded-xl bg-paper p-6 text-paper-foreground select-text lg:p-9">
            <div>
              <h2 className="text-[32px] break-words">{open.subject}</h2>
              <p className="text-paper-muted">{open.from}, {formatMailDate(open.date)}</p>
            </div>
            <div className="rounded-lg bg-[#fffaf2] px-5 py-4">
              <h3 className="text-lg">Résumé par l’IA</h3>
              <p className="text-lg">{summary?.summary ?? (ai.status === "working" ? "En cours…" : "Pas encore de résumé.")}</p>
              {summary?.action && <p className="mt-1 font-semibold">À faire : {summary.action}</p>}
            </div>
            <p className="max-w-[65ch] [overflow-wrap:anywhere] whitespace-pre-line">{open.body || "Ce mail ne contient pas de texte."}</p>
            <Button variant="secondary" className="self-start" onClick={() => openLink(open.link)}>Ouvrir dans Gmail</Button>
          </article>
        </div>
      ) : (
        !inbox.error && (
          <p>{filter === "all" ? "Aucun mail récent." : filter === "unread" ? "Aucun mail non lu." : "Aucun mail ne demande d’action."}</p>
        )
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-muted-foreground">
        <AiStatus mail={mail} />
        <p className="flex items-center gap-1 text-sm">
          {inbox.gmail}
          <Button variant="ghost" onClick={() => void mail.disconnect()}>Déconnecter</Button>
        </p>
      </div>
    </>
  );
}
