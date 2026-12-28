import { CalendarDays, Check, Copy, Euro, ExternalLink, Hash, Package, Sparkles, Undo2, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Avatar } from "@/components/avatar";
import { BoxIcon } from "@/components/box-icon";
import { BorderBeam } from "@/components/effects/border-beam";
import { Tick } from "@/components/effects/settle";
import { MailBody } from "@/components/mail-body";
import { CategoryMenu } from "@/components/mail-category";
import { Button } from "@/components/ui/button";
import { openLink } from "@/lib/deals";
import { formatFullDate } from "@/lib/format";
import { mailSite } from "@/lib/mail-html";
import type { Mail, MailState } from "@/lib/mails";
import { formatDay, formatDeadline } from "@/lib/sorting";
import { cn } from "@/lib/utils";

export function Deadline({ day, className }: { day: string; className?: string }) {
  const { soon, past } = formatDay(day);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap [&_svg]:size-3.5",
        soon ? "bg-[#ffd98a]/20 text-[#ffe3a8]" : past ? "bg-white/8 text-muted-foreground" : "bg-white/12",
        className,
      )}
    >
      <CalendarDays aria-hidden />
      {formatDeadline(day)}
    </span>
  );
}

/** Une info du mail. Un numéro se copie d'un clic. */
function Fact({ Icon, label, value, copy = false }: { Icon: LucideIcon; label: string; value: string; copy?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg bg-white/7 py-2 pr-2 pl-3.5">
      <Icon aria-hidden className="size-5 shrink-0 text-ring" />
      <div className="min-w-0 flex-1">
        <dt className="text-sm text-foreground/75">{label}</dt>
        <dd className="truncate font-semibold" title={value}>
          {value}
        </dd>
      </div>
      {copy && (
        <Button
          variant="ghost"
          size="icon"
          className="size-9"
          aria-label={copied ? "Copié" : `Copier : ${label}`}
          title={copied ? "Copié" : "Copier"}
          onClick={() =>
            void navigator.clipboard.writeText(value).then(
              () => setCopied(true),
              () => {},
            )
          }
        >
          {copied ? <Check /> : <Copy />}
        </Button>
      )}
    </div>
  );
}

function capital(text: string) {
  return text[0].toUpperCase() + text.slice(1);
}

/** Ce que l'IA a compris : le résumé, ce qu'il faut faire et les infos utiles. */
function Essentials({ mail, state: { notes, done, ai, markDone } }: { mail: Mail; state: MailState }) {
  const note = notes[mail.id];
  if (!note)
    return (
      <section className="relative shrink-0 rounded-xl bg-primary/12 px-5 py-4">
        {ai.status === "working" && <BorderBeam />}
        <p className="flex items-center gap-2.5 text-foreground/85">
          <Sparkles className="size-4.5 text-ring" />
          {ai.status === "working" ? "L’IA va lire ce mail…" : "L’IA n’a pas encore lu ce mail."}
        </p>
      </section>
    );
  const isDone = done[mail.id];
  // La lueur ne passe que si la personne vient de cliquer, pas en rouvrant un mail déjà traité.
  const [justDone, setJustDone] = useState(false);
  const facts = note.amount || note.order || note.parcel || note.date;
  return (
    <section className="relative flex shrink-0 flex-col gap-4 rounded-xl bg-primary/12 px-5 py-4 shadow-[inset_0_0_0_1px_rgb(170_214_255/0.14)]">
      <p className="flex gap-2.5 text-lg leading-snug">
        <Sparkles aria-label="Résumé par l’IA" className="mt-1 size-4.5 shrink-0 text-ring" />
        {note.summary}
      </p>
      {note.action && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-white/10 pt-4">
          <div className="min-w-0 flex-1 basis-64">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <strong className={cn("text-xl leading-tight font-medium", isDone && "text-foreground/60 line-through")}>
                {note.action}
              </strong>
              {justDone && isDone && (
                <span className="tick-pop order-first grid size-7 place-items-center rounded-full bg-[#5ce0b8] text-[#06231a]">
                  <Tick drawn className="size-4.5" />
                </span>
              )}
              {note.deadline && !isDone && <Deadline day={note.deadline} />}
            </p>
            {note.reason && !isDone && <p className="mt-1 text-foreground/80">{note.reason}</p>}
          </div>
          <Button
            variant={isDone ? "ghost" : "default"}
            title="Coché dans l’app seulement, rien ne change dans ta boîte mail"
            onClick={() => {
              setJustDone(!isDone);
              markDone(mail.id, !isDone);
            }}
          >
            {isDone ? <Undo2 /> : <Check />}
            {isDone ? "Remettre à traiter" : "C’est fait"}
          </Button>
        </div>
      )}
      {justDone && isDone && <span aria-hidden className="settle-glow" />}
      {facts && (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-2.5">
          {note.amount && <Fact Icon={Euro} label="Montant" value={note.amount} />}
          {note.date && <Fact Icon={CalendarDays} label="Date" value={capital(formatDay(note.date).text)} />}
          {note.order && <Fact Icon={Hash} label="Référence" value={note.order} copy />}
          {note.parcel && <Fact Icon={Package} label="Numéro de suivi" value={note.parcel} copy />}
        </dl>
      )}
    </section>
  );
}

export function MailReader({ mail, state }: { mail: Mail; state: MailState }) {
  return (
    <div className="flex h-full flex-col [--from:6px] *:rise [&>:nth-child(2)]:[--i:1.5]">
      <header className="flex flex-col gap-4 border-b px-5 pt-5 pb-4 sm:px-7">
        <h2 className="line-clamp-2 text-[22px] break-words">{mail.subject}</h2>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
          <Avatar name={mail.from} address={mail.address} className="size-12 text-xl" />
          <div className="min-w-0 flex-1 basis-60">
            <p className="truncate font-semibold">
              {mail.from}
              {mail.address && mail.address !== mail.from && <span className="ml-2 text-sm font-normal text-muted-foreground">{mail.address}</span>}
            </p>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <BoxIcon box={mailSite(mail.link)} /> {formatFullDate(mail.date)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <CategoryMenu mail={mail} state={state} />
            <Button variant="secondary" onClick={() => openLink(mail.link)}>
              <ExternalLink />
              Ouvrir dans {mailSite(mail.link)}
            </Button>
          </div>
        </div>
      </header>
      <div className="flex flex-col gap-5 px-5 py-5 sm:px-7 panes:scroll-area panes:min-h-0 panes:flex-1">
        {state.categories.get(mail.id) !== "news" && <Essentials mail={mail} state={state} />}
        <MailBody mail={mail} />
      </div>
    </div>
  );
}
