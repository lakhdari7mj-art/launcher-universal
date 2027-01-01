import { CalendarDays, CalendarRange, Check, CircleCheck, Shapes } from "lucide-react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { AgendaMenu } from "@/components/connect-agenda";
import { ConnectMail } from "@/components/connect-mail";
import { settled } from "@/components/effects/settle";
import { blend, Entries, KINDS, type Entry, type Rest } from "@/components/planning-items";
import { PlanningMonth } from "@/components/planning-month";
import { Button } from "@/components/ui/button";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import type { AgendaState, Moment } from "@/lib/agenda";
import { split, type Kind, type Task } from "@/lib/planning";
import { load, store } from "@/lib/storage";
import { cn } from "@/lib/utils";

type Props = Rest & { agenda: AgendaState };

/** Un groupe hors de la semaine. */
function Group({ title, entries, empty, ...rest }: Rest & { title: string; entries: Entry[]; empty: string; dated?: boolean }) {
  return (
    <Card className="gap-3 rounded-xl p-3 xl:min-h-0 xl:flex-1">
      <h2 className="flex items-baseline justify-between gap-3 px-2 pt-1 text-lg">
        {title}
        {entries.length > 0 && <span className="text-base text-foreground/75 tabular-nums">{entries.length}</span>}
      </h2>
      {/* La liste reste là même vide : sa dernière tâche cochée finit de partir. */}
      <ul className="grid content-start gap-2 rounded-xl empty:hidden sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] xl:scroll-area xl:min-h-0">
        <Entries entries={entries} {...rest} />
      </ul>
      {entries.length === 0 && <p className="px-2 pb-2 text-foreground/75">{empty}</p>}
    </Card>
  );
}

/** Une section par type, avec les dates sur chaque carte. Un type vide ne prend pas de place. */
function ByKind({ tasks, moments, ...rest }: Rest & { tasks: Task[]; moments: Moment[] }) {
  const sections = (Object.keys(KINDS) as Kind[])
    .map((kind) => ({ kind, entries: blend(tasks.filter((t) => t.kind === kind), kind === "appointment" ? moments : []) }))
    .filter((s) => s.entries.length > 0);
  const still = useReducedMotionConfig();
  if (sections.length === 0)
    return (
      <Card className="rise items-center gap-3 py-16 text-center">
        <CircleCheck aria-hidden strokeWidth={1.3} className="size-12 text-[#9fe0b4]" />
        <p className="text-lg">Tout est fait.</p>
      </Card>
    );
  return (
    <div className="grid gap-(--gap) sm:grid-cols-[repeat(auto-fit,minmax(290px,1fr))] xl:min-h-0 xl:flex-1 xl:grid-cols-[repeat(auto-fit,minmax(255px,1fr))] xl:auto-rows-[minmax(0,1fr)]">
      <AnimatePresence initial={false}>
      {sections.map(({ kind, entries }) => {
        const { plural, Icon, color } = KINDS[kind];
        return (
          <motion.section key={kind} layout="position" exit={settled(still)} aria-label={plural} className="glass flex min-w-0 flex-col gap-3 rounded-xl p-3 xl:min-h-0">
            <h2 className="flex items-center gap-3 px-1.5 pt-1 text-lg">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
                <Icon aria-hidden strokeWidth={1.6} className="size-5.5" />
              </span>
              <span className="flex-1 truncate">{plural}</span>
              <span className="text-base font-normal text-foreground/75 tabular-nums">{entries.length}</span>
            </h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] content-start gap-2 rounded-xl xl:scroll-area xl:min-h-0">
              <Entries entries={entries} dated {...rest} />
            </ul>
          </motion.section>
        );
      })}
      </AnimatePresence>
    </div>
  );
}

export function PlanningTab({ state, agenda, onOpenMail }: Props) {
  const [showDone, setShowDone] = useState(false);
  const [view, setView] = useState<"kind" | "day" | "month">(() => load("planning-view", "kind"));
  const { inbox, tasks } = state;
  const { days, late, later, undated, done } = split(tasks);
  const rest = { state, onOpenMail };
  const left = tasks.length - done.length;
  // Un rendez-vous peut être dans l'agenda et dans un mail : la tâche suffit, elle mène au mail.
  const alone = (m: Moment) => !tasks.some((t) => !t.done && t.kind === "appointment" && t.day === m.day && t.time !== null && t.time === m.time);
  const moments = agenda.moments.filter(alone);

  if (state.connected === false && agenda.loaded && !agenda.connected)
    return (
      <div className="flex flex-col gap-5 pr-6 pl-2">
        <h1 className="text-[28px]">Planning</h1>
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte mail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">
            L’IA de ton PC y trouvera tes rendez-vous, tes factures, tes colis et le reste, et les rangera ici jour par jour.
          </p>
          <div className="flex flex-wrap gap-3">
            <ConnectMail mail={state} />
            <AgendaMenu agenda={agenda} />
          </div>
        </Card>
      </div>
    );

  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-4 pr-6 pb-4 pl-2 xl:overflow-visible">
      <header className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-[26px]">
          <TitleIcon icon={CalendarDays} />
          <span>
            Planning
            {inbox && (
              <span className="ml-3 text-base font-normal tracking-normal text-muted-foreground">
                {left === 0 ? "Rien à faire" : left === 1 ? "1 chose à faire" : `${left} choses à faire`}
              </span>
            )}
          </span>
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Ranger par"
            value={view}
            onChange={(next) => {
              store("planning-view", next);
              setView(next);
            }}
            options={[
              ["kind", <><Shapes aria-hidden className="size-4" /> Par type</>],
              ["day", <><CalendarDays aria-hidden className="size-4" /> Par jour</>],
              ["month", <><CalendarRange aria-hidden className="size-4" /> Par mois</>],
            ]}
          />
        {done.length > 0 && view !== "month" && (
          <Button variant="secondary" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            <Check /> {showDone ? "Masquer ce qui est fait" : done.length === 1 ? "Voir la tâche faite" : `Voir les ${done.length} tâches faites`}
          </Button>
        )}
          <AgendaMenu agenda={agenda} />
        </div>
      </header>
      {agenda.error && (
        <p role="alert" className="text-destructive">
          {agenda.error}
        </p>
      )}
      {!inbox ? (
        <Skeleton className="h-96" />
      ) : view === "month" ? (
        <PlanningMonth moments={agenda.all.filter(alone)} {...rest} />
      ) : tasks.length === 0 && moments.length === 0 ? (
        <Card className="items-center gap-3 py-16 text-center">
          <CircleCheck aria-hidden strokeWidth={1.3} className="size-12 text-[#9fe0b4]" />
          <p className="max-w-[48ch] text-lg text-balance">
            {state.ai.status === "idle" ? "Tes mails des deux dernières semaines n’attendent rien de toi." : "Rien pour l’instant. Les tâches arrivent ici quand l’IA a lu tes mails."}
          </p>
        </Card>
      ) : view === "kind" ? (
        showDone && done.length > 0 ? (
          <Group title="Fait" entries={blend(done, [])} empty="" {...rest} />
        ) : (
          <ByKind tasks={tasks.filter((t) => !t.done)} moments={moments} {...rest} />
        )
      ) : (
        <>
          <section aria-label="Les sept prochains jours" className="flex flex-col gap-(--gap) xl:grid xl:min-h-0 xl:flex-[1.35] xl:grid-cols-7">
            {days.map(({ day, name, date, tasks }, i) => {
              const all = blend(i === 0 ? [...late, ...tasks] : tasks, moments.filter((m) => m.day === day));
              return (
                <section
                  key={day}
                  aria-label={`${name} ${date}`}
                  className={cn("glass flex min-w-0 flex-col gap-3 rounded-xl p-3 xl:min-h-0", i === 0 && "shadow-[inset_0_0_0_1px_rgb(140_208_250/0.38)]", all.length === 0 && i > 0 && "max-xl:hidden")}
                >
                  <h2 className="px-1.5 pt-1">
                    <span className={cn("block text-lg leading-tight", all.length === 0 && "text-foreground/75")}>{name}</span>
                    <span className="text-sm font-normal text-foreground/75">{date}</span>
                  </h2>
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] content-start gap-2 rounded-xl empty:hidden xl:scroll-area xl:min-h-0">
                    <Entries entries={all} {...rest} />
                  </ul>
                  {all.length === 0 && <p className="px-1.5 text-sm text-foreground/75">Rien de prévu</p>}
                </section>
              );
            })}
          </section>
          <div className="flex flex-col gap-(--gap) xl:min-h-0 xl:flex-1 xl:flex-row">
            {showDone && done.length > 0 ? (
              <Group title="Fait" entries={blend(done, [])} empty="" {...rest} />
            ) : (
              <>
                <Group title="Plus tard" entries={blend(later, moments.filter((m) => m.day > days[6].day))} empty="Rien au-delà de sept jours." dated {...rest} />
                <Group title="Sans date" entries={blend(undated, [])} empty="Tout a une date." {...rest} />
              </>
            )}
          </div>
        </>
      )}
      <AiStatus mail={state} className="text-muted-foreground" />
    </div>
  );
}
