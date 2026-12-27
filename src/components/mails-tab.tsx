import { useState } from "react";

import { Example } from "@/components/home-tab";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { sampleMails, type MailBox } from "@/lib/samples";
import { cn } from "@/lib/utils";

export function MailsTab() {
  const [box, setBox] = useState<"all" | MailBox>("all");
  const [openId, setOpenId] = useState(sampleMails[0].id);
  const mails = sampleMails.filter((m) => box === "all" || m.box === box);
  const open = mails.find((m) => m.id === openId) ?? mails[0];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-[38px]">Mails <Example /></h1>
        <ToggleGroup type="single" aria-label="Boîte mail" value={box} onValueChange={(v) => v && setBox(v as typeof box)}>
          <ToggleGroupItem value="all">Tous</ToggleGroupItem>
          <ToggleGroupItem value="Gmail">Gmail</ToggleGroupItem>
          <ToggleGroupItem value="Outlook">Outlook</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <p className="-mt-3 text-muted-foreground">Gmail et Outlook ne sont pas encore connectés. Ces mails sont fictifs.</p>
      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="Liste des mails" className="flex min-w-0 flex-[1_1_380px] flex-col gap-1 rounded-xl bg-card p-2.5">
          {mails.map((mail) => (
            <button
              key={mail.id}
              type="button"
              aria-pressed={mail === open}
              onClick={() => setOpenId(mail.id)}
              className={cn(
                "press cursor-pointer rounded-lg px-4 py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                mail === open ? "bg-accent" : "hover:bg-secondary",
              )}
            >
              <span className="flex justify-between gap-3">
                <strong className="font-heading text-lg font-semibold">{mail.from}</strong>
                <span className="text-sm whitespace-nowrap text-[#b9d3d2]">{mail.box}, {mail.time}</span>
              </span>
              <span className="block text-[#d3e4e2]">{mail.subject}</span>
            </button>
          ))}
        </section>
        <article className="flex min-w-0 flex-[2_1_460px] flex-col gap-5 rounded-xl bg-paper p-6 text-paper-foreground select-text lg:p-9">
          <div>
            <h2 className="text-[32px]">{open.subject}</h2>
            <p className="text-paper-muted">{open.from}, {open.time}, reçu sur {open.box}</p>
          </div>
          <div className="rounded-lg bg-[#fffaf2] px-5 py-4">
            <h3 className="text-lg">Résumé par l’IA</h3>
            <p className="text-lg">{open.summary}</p>
          </div>
          <p className="max-w-[65ch] whitespace-pre-line">{open.body}</p>
        </article>
      </div>
    </>
  );
}
