import { ExternalLink, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { AskMails } from "@/components/ask-mails";
import { ConnectGmail } from "@/components/connect-gmail";
import { BorderBeam } from "@/components/effects/border-beam";
import { Glider } from "@/components/effects/glider";
import { MailBody } from "@/components/mail-body";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { formatFullDate, formatMailDate } from "@/lib/format";
import type { Mail, MailState } from "@/lib/mails";
import { cn } from "@/lib/utils";

type Filter = "all" | "unread" | "todo";

const AVATARS = ["#ff9d7a", "#ffd07a", "#9fe0b4", "#8fd3f0", "#b9b6ff", "#f5a9d0"];

function Avatar({ name, className }: { name: string; className?: string }) {
  const color = AVATARS[[...name].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % AVATARS.length];
  const letter = /[\p{L}\p{N}]/u.exec(name)?.[0].toUpperCase() ?? "?";
  return (
    <span
      aria-hidden
      style={{ background: color }}
      className={cn("grid size-10 shrink-0 place-items-center rounded-full font-heading text-lg font-semibold text-[#12191d]", className)}
    >
      {letter}
    </span>
  );
}

function Reader({ open, mail: { summaries, ai } }: { open: Mail; mail: MailState }) {
  const summary = summaries[open.id];
  const working = !summary && ai.status === "working";
  return (
    <div className="flex h-full flex-col [--from:6px] *:rise [&>:nth-child(2)]:[--i:1.5]">
      <header className="flex flex-col gap-4 border-b px-5 pt-5 pb-4 sm:px-7">
        <h2 className="line-clamp-2 text-[26px] tracking-[-0.01em] break-words">{open.subject}</h2>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
          <Avatar name={open.from} className="size-12 text-xl" />
          <div className="min-w-0 flex-1 basis-60">
            <p className="truncate font-semibold">
              {open.from}
              {open.address && open.address !== open.from && <span className="ml-2 text-sm font-normal text-muted-foreground">{open.address}</span>}
            </p>
            <p className="text-sm text-muted-foreground">{formatFullDate(open.date)}</p>
          </div>
          <Button variant="secondary" onClick={() => openLink(open.link)}>
            <ExternalLink />
            Ouvrir dans Gmail
          </Button>
        </div>
      </header>
      <div className="flex flex-col gap-5 px-5 py-5 sm:px-7 panes:scroll-area panes:min-h-0 panes:flex-1">
        <div className="relative rounded-lg shrink-0 bg-primary/14 px-5 py-4">
          {working && <BorderBeam />}
          <h3 className="flex items-center gap-2 text-[17px] text-ring">
            <Sparkles className="size-4.5" />
            Résumé par l’IA
          </h3>
          <p
            key={summary ? "ready" : "waiting"}
            className="mt-1 text-lg transition-[opacity,filter] duration-300 ease-out starting:opacity-0 motion-safe:starting:blur-[6px]"
          >
            {summary?.summary ?? (working ? "En cours…" : "Pas encore de résumé.")}
          </p>
          {summary?.action && <p className="mt-1 font-semibold">À faire : {summary.action}</p>}
        </div>
        <MailBody mail={open} />
      </div>
    </div>
  );
}

export function MailsTab({ mail, selected, onSelect }: { mail: MailState; selected: string | null; onSelect: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const article = useRef<HTMLElement>(null);
  const { inbox, summaries } = mail;

  if (!inbox)
    return (
      <div className="flex flex-col gap-5 pr-6 pl-2">
        <h1 className="text-[34px] tracking-[-0.015em]">Mails</h1>
        <Skeleton className="h-96" />
      </div>
    );
  if (!inbox.gmail)
    return (
      <div className="flex flex-col gap-5 pr-6 pl-2">
        <h1 className="text-[34px] tracking-[-0.015em]">Mails</h1>
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte Gmail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">
            Tes mails des deux dernières semaines s’afficheront ici, chacun avec un résumé écrit par l’IA sur ton PC.
          </p>
          <ConnectGmail connect={mail.connect} />
        </Card>
      </div>
    );

  const mails = inbox.mails.filter((m) => filter === "all" || (filter === "unread" ? m.unread : summaries[m.id]?.action));
  const open = mails.find((m) => m.id === selected) ?? mails[0];
  const pick = (id: string) => {
    onSelect(id);
    // En petite fenêtre, la liste est au-dessus du mail.
    if (article.current && article.current.getBoundingClientRect().top > window.innerHeight / 2)
      article.current.scrollIntoView({ behavior: "smooth" });
  };
  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-4 pr-6 pb-4 pl-2 panes:overflow-visible">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[34px] tracking-[-0.015em]">Mails</h1>
        <Segmented
          label="Mails à afficher"
          value={filter}
          onChange={setFilter}
          options={[
            ["all", "Tous"],
            ["unread", "Non lus"],
            ["todo", "À faire"],
          ]}
        />
      </div>
      <AskMails />
      {inbox.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-destructive">
          {inbox.error}
          <Button variant="secondary" onClick={() => void mail.refresh()}>
            Réessayer
          </Button>
        </div>
      )}
      {open ? (
        <div className="flex flex-col gap-5 panes:min-h-0 panes:flex-1 panes:flex-row">
          <motion.section
            layoutScroll
            aria-label="Liste des mails"
            className="glass scroll-area flex max-h-[45vh] min-w-0 shrink-0 flex-col gap-1 rounded-xl p-2 panes:max-h-none panes:w-90"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {mails.map((m) => (
                <motion.button
                  key={m.id}
                  layout="position"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                  type="button"
                  aria-pressed={m === open}
                  onClick={() => pick(m.id)}
                  className="relative flex shrink-0 cursor-pointer gap-3 rounded-lg px-3 py-3 text-left outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
                >
                  {m === open && <Glider group="mail" radius={12} className="bg-accent" />}
                  <Avatar name={m.from} className="relative" />
                  <span className="relative min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className={cn("min-w-0 flex-1 truncate", m.unread ? "font-semibold" : "text-foreground/85")}>{m.from}</span>
                      <span className="text-[13px] whitespace-nowrap text-muted-foreground">{formatMailDate(m.date)}</span>
                      {m.unread && <span role="img" aria-label="Non lu" className="size-2.5 shrink-0 self-center rounded-full bg-primary" />}
                    </span>
                    <span className={cn("block truncate", m.unread ? "font-medium" : "text-foreground/85")}>{m.subject}</span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">{summaries[m.id]?.summary ?? m.body.slice(0, 160)}</span>
                  </span>
                </motion.button>
              ))}
            </AnimatePresence>
          </motion.section>
          <article ref={article} className="glass min-w-0 flex-1 overflow-hidden rounded-xl select-text">
            <Reader key={open.id} open={open} mail={mail} />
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
          <Button variant="ghost" onClick={() => void mail.disconnect()}>
            Déconnecter
          </Button>
        </p>
      </div>
    </div>
  );
}
