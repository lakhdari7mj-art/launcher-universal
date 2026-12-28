import { ChevronRight, CircleCheck, Inbox, ListTodo, Mail as MailIcon, Newspaper, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { AskMails } from "@/components/ask-mails";
import { Avatar } from "@/components/avatar";
import { BoxIcon, type Box } from "@/components/box-icon";
import { ConnectMail, MailboxMenu } from "@/components/connect-mail";
import { CheckButton } from "@/components/effects/check-button";
import { Glider } from "@/components/effects/glider";
import { SCENE_MS, sceneOf } from "@/components/effects/scene";
import { offerUndo, SettleList, SettleRow, useSettle } from "@/components/effects/settle";
import { CATEGORIES, ORDER } from "@/components/mail-category";
import { Deadline, MailReader } from "@/components/mail-reader";
import { Button } from "@/components/ui/button";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMailDate } from "@/lib/format";
import { mailSite } from "@/lib/mail-html";
import type { Mail, MailState } from "@/lib/mails";
import type { Category } from "@/lib/sorting";
import { cn } from "@/lib/utils";

type View = "all" | "todo" | Category;

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset";

/** Les vues à gauche, ou en ligne au-dessus de la liste dans une petite fenêtre. */
function Views({ view, onChange, state }: { view: View; onChange: (view: View) => void; state: MailState }) {
  const count = (category: Category) => state.inbox?.mails.filter((m) => state.categories.get(m.id) === category).length ?? 0;
  const views: [View, string, LucideIcon, string, number][] = [
    ["all", "Boîte de réception", Inbox, "#f4f7f8", state.useful.length],
    ["todo", "À traiter", ListTodo, "#ffe3a8", state.todo.length],
    ...ORDER.map((c): [View, string, LucideIcon, string, number] => [c, CATEGORIES[c].label, CATEGORIES[c].Icon, CATEGORIES[c].color, count(c)]),
  ];
  return (
    <nav
      aria-label="Catégories de mails"
      className="glass flex shrink-0 gap-1 overflow-x-auto rounded-xl p-2 [scrollbar-width:none] xl:scroll-area xl:w-62 xl:flex-col"
    >
      {views
        // Une catégorie vide ne sert à rien, sauf si on y est.
        .filter(([value, , , , total]) => total > 0 || value === "all" || value === "todo" || value === view)
        .map(([value, label, Icon, color, total]) => (
          <button
            key={value}
            type="button"
            aria-current={value === view}
            onClick={() => onChange(value)}
            className={cn("press relative flex h-11 shrink-0 cursor-pointer items-center gap-3 rounded-lg px-3 text-left hover:bg-secondary", FOCUS)}
          >
            {value === view && <Glider group="mail-view" radius={18} className="control-on" />}
            <Icon aria-hidden strokeWidth={1.8} className="relative size-5 shrink-0" style={{ color }} />
            <span className="relative flex-1 whitespace-nowrap">{label}</span>
            <span className="relative text-sm text-foreground/75 tabular-nums">{total}</span>
          </button>
        ))}
    </nav>
  );
}

function Row({ mail, state, open, onPick }: { mail: Mail; state: MailState; open: boolean; onPick: () => void }) {
  const note = state.notes[mail.id];
  const category = state.categories.get(mail.id);
  const { Icon, color } = CATEGORIES[category ?? "other"];
  const { settling: leaving, mark } = useSettle();
  // Dans « Toutes », le mail traité reste dans la liste : il glisse plus bas, coche faite.
  const [just, setJust] = useState(false);
  // Coché ici ou dans le mail ouvert à côté : la scène se joue de la même façon.
  const done = !!state.done[mail.id];
  const [was, setWas] = useState(done);
  if (done !== was) {
    setWas(done);
    setJust(done);
  }
  useEffect(() => {
    if (!just) return;
    const timer = window.setTimeout(() => setJust(false), SCENE_MS + 100);
    return () => window.clearTimeout(timer);
  }, [just]);
  const settling = leaving || just;
  const waiting = note?.action && (!done || settling) && category !== "news";
  // L'essentiel est sur le bouton ; la coche est à côté, pas dedans.
  return (
    <SettleRow settling={settling} scene={note ? sceneOf(mail, note) : "mail"} layoutDependency={state.done} className="shrink-0 rounded-lg">
    <button
      type="button"
      aria-pressed={open}
      onClick={onPick}
      className={cn("press relative flex w-full shrink-0 cursor-pointer gap-3 rounded-lg px-3 py-3 text-left hover:bg-secondary", FOCUS)}
    >
      {open && <Glider group="mail" radius={18} className="control-on" />}
      <span className="relative self-start">
        <Avatar name={mail.from} address={mail.address} />
        {category && (
          <span className="absolute -right-1.5 -bottom-1.5 grid size-5.5 place-items-center rounded-full bg-[#0f1a21]">
            <Icon aria-label={CATEGORIES[category].label} strokeWidth={2.2} className="size-3.5" style={{ color }} />
          </span>
        )}
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={cn("min-w-0 flex-1 truncate", mail.unread ? "font-semibold" : "text-foreground/85")}>{mail.from}</span>
          <BoxIcon box={mailSite(mail.link)} className="size-3.5 self-center" />
          <span className="text-[13px] whitespace-nowrap text-foreground/75">{formatMailDate(mail.date)}</span>
          {mail.unread && <span role="img" aria-label="Non lu" className="size-2.5 shrink-0 self-center rounded-full bg-primary" />}
        </span>
        {waiting ? (
          <>
            <strong className={cn("mt-0.5 block pr-10 text-lg leading-tight font-medium", settling && "line-through opacity-70")}>{note.action}</strong>
            <span className="mt-0.5 line-clamp-2 text-sm text-foreground/80">{note.reason ?? note.summary}</span>
            {note.deadline && <Deadline day={note.deadline} className="mt-2" />}
          </>
        ) : (
          <>
            <span className={cn("block truncate", mail.unread ? "font-medium" : "text-foreground/85")}>{mail.subject}</span>
            <span className="line-clamp-2 text-sm text-foreground/75">{note?.summary ?? mail.body.slice(0, 160)}</span>
          </>
        )}
      </span>
    </button>
    {waiting && (
      <CheckButton
        settling={settling}
        label={`C’est fait : ${note.action}`}
        onClick={() => {
          mark(true);
          state.markDone(mail.id, true);
          offerUndo("Mail traité", note.action ?? mail.subject, () => state.markDone(mail.id, false));
        }}
        className="absolute top-8 right-1.5"
      />
    )}
    </SettleRow>
  );
}

const Heading = ({ children }: { children: React.ReactNode }) => (
  <li className="px-3 pt-2 pb-1 wide:col-span-full">
    <h2 className="font-sans text-sm font-medium text-foreground/75">{children}</h2>
  </li>
);

export function MailsTab({ mail: full, selected, onSelect }: { mail: MailState; selected: string | null; onSelect: (id: string) => void }) {
  const [view, setView] = useState<View>("all");
  const article = useRef<HTMLElement>(null);
  const [chosen, setChosen] = useState<Box | null>(null);
  // Choisir une boîte n'a de sens qu'avec les deux.
  const both = !!full.inbox?.gmail && full.inbox.outlook;
  const only = (box: Box | null): MailState => {
    const keep = (m: Mail) => mailSite(m.link) === box;
    if (!box || !full.inbox) return full;
    return { ...full, inbox: { ...full.inbox, mails: full.inbox.mails.filter(keep) }, todo: full.todo.filter(keep), useful: full.useful.filter(keep), news: full.news.filter(keep) };
  };
  const state = only(both ? chosen : null);
  const { inbox, todo, useful, news, categories } = state;

  if (!inbox)
    return (
      <div className="flex flex-col gap-5 pr-6 pl-2">
        <h1 className="flex items-center gap-3 text-[26px]">
        <TitleIcon icon={MailIcon} />
        Mails
      </h1>
        <Skeleton className="h-96" />
      </div>
    );
  if (!state.connected)
    return (
      <div className="flex flex-col gap-5 pr-6 pl-2">
        <h1 className="flex items-center gap-3 text-[26px]">
        <TitleIcon icon={MailIcon} />
        Mails
      </h1>
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte mail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">
            Tes mails des deux dernières semaines s’afficheront ici, triés et résumés par l’IA sur ton PC.
          </p>
          <ConnectMail mail={state} />
        </Card>
      </div>
    );

  // Un mail qui vient de changer de catégorie reste ouvert, même s'il quitte la vue.
  const wanted = full.inbox?.mails.find((m) => m.id === selected);
  const urgent = view === "all" || view === "todo" ? todo : [];
  const others = view === "todo" ? [] : view === "all" ? useful.filter((m) => !todo.includes(m)) : inbox.mails.filter((m) => categories.get(m.id) === view);
  const open = wanted ?? urgent[0] ?? others[0];
  const pick = (id: string) => {
    onSelect(id);
    // En petite fenêtre, la liste est au-dessus du mail.
    if (article.current && article.current.getBoundingClientRect().top > window.innerHeight / 2)
      article.current.scrollIntoView({ behavior: "smooth" });
  };
  const change = (next: View) => {
    setView(next);
    // Le premier mail de la nouvelle vue s'ouvre.
    const first = next === "todo" ? todo[0] : next === "all" ? (todo[0] ?? useful[0]) : inbox.mails.find((m) => categories.get(m.id) === next);
    if (first) onSelect(first.id);
  };
  const choose = (box: Box | null) => {
    setChosen(box);
    setView("all");
    const next = only(box);
    const first = next.todo[0] ?? next.useful[0];
    if (first) onSelect(first.id);
  };
  const row = (m: Mail) => <Row key={m.id} mail={m} state={state} open={m === open} onPick={() => pick(m.id)} />;

  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-4 pr-6 pb-4 pl-2 panes:overflow-visible">
      <div className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-[26px]">
          <TitleIcon icon={MailIcon} />
          Mails
        </h1>
        {both && (
          <Segmented
            label="Boîte mail"
            value={chosen ?? "both"}
            onChange={(box) => choose(box === "both" ? null : box)}
            options={[
              ["both", "Toutes"],
              ["Gmail", <><BoxIcon silent box="Gmail" /> Gmail</>],
              ["Outlook", <><BoxIcon silent box="Outlook" /> Outlook</>],
            ]}
          />
        )}
      </div>
      <AskMails read={{ ledger: full.ledger, searched: full.searched, reading: full.unfinished }} />
      {inbox.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-destructive">
          {inbox.error}
          <Button variant="secondary" onClick={() => void state.refresh()}>
            Réessayer
          </Button>
        </div>
      )}
      {(full.inbox?.mails.length ?? 0) > 0 ? (
        <div className="flex flex-col gap-4 panes:min-h-0 panes:flex-1 xl:flex-row">
          <Views view={view} onChange={change} state={state} />
          <div className="flex min-w-0 flex-col gap-4 panes:min-h-0 panes:flex-1 panes:flex-row">
            <section
              aria-label="Liste des mails"
              className="glass scroll-area max-h-[55vh] min-w-0 shrink-0 rounded-xl p-2 panes:max-h-none panes:w-[clamp(320px,30%,430px)] wide:w-auto wide:flex-[1.1]"
            >
              {/* Chaque vue arrive d'un bloc : la liste est lue souvent, elle ne doit pas faire attendre. */}
              <div key={view} className="rise flex flex-col gap-1 [--from:6px]">
                <ul className="flex flex-col gap-1 wide:grid wide:grid-cols-[repeat(auto-fill,minmax(360px,1fr))] wide:content-start">
                  <SettleList>
                    {view === "all" && urgent.length > 0 && <Heading key="todo">À traiter</Heading>}
                    {urgent.map(row)}
                    {view === "all" && urgent.length > 0 && others.length > 0 && <Heading key="rest">Le reste</Heading>}
                    {others.map(row)}
                  </SettleList>
                </ul>
                {view === "todo" && todo.length === 0 && (
                  <p className="flex flex-col items-center gap-3 px-6 py-12 text-center text-foreground/80">
                    <CircleCheck aria-hidden strokeWidth={1.5} className="size-10 text-[#9fe0b4]" />
                    {state.ai.status === "working" ? "Rien pour l’instant, je lis encore tes mails." : "Rien à traiter, tu es à jour."}
                  </p>
                )}
                {view === "all" && inbox.mails.length === 0 && <p className="px-6 py-12 text-center text-foreground/80">Aucun mail récent dans cette boîte.</p>}
                {view === "all" && news.length > 0 && (
                  <button
                    type="button"
                    onClick={() => change("news")}
                    className={cn(
                      "press mt-1 flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-left text-foreground/80 hover:bg-secondary",
                      FOCUS,
                    )}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10">
                      <Newspaper aria-hidden className="size-5" />
                    </span>
                    <span className="flex-1">{news.length === 1 ? "Une newsletter ou pub" : `${news.length} newsletters et pubs`}</span>
                    <ChevronRight aria-hidden className="size-5" />
                  </button>
                )}
              </div>
            </section>
            {open && (
              <article ref={article} className="glass min-w-0 flex-1 overflow-hidden rounded-xl select-text wide:max-w-[1500px]">
                <MailReader key={open.id} mail={open} state={state} />
              </article>
            )}
          </div>
        </div>
      ) : (
        !inbox.error && <p>Aucun mail récent.</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-muted-foreground">
        <AiStatus mail={state} />
        <p className="flex items-center gap-1 text-sm">
          <MailboxMenu mail={state} />
        </p>
      </div>
    </div>
  );
}
