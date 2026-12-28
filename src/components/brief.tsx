import { Moon, Sun, Sunrise } from "lucide-react";

import { AiStatus } from "@/components/ai-status";
import { Avatar } from "@/components/avatar";
import { CheckButton } from "@/components/effects/check-button";
import { ConnectMail } from "@/components/connect-mail";
import type { DealsState } from "@/components/deals";
import { sceneOf } from "@/components/effects/scene";
import { offerUndo, SettleList, SettleRow, useSettle } from "@/components/effects/settle";
import { SceneArt } from "@/components/game-art";
import { Card, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { formatDealEnd, formatPrice } from "@/lib/format";
import type { Mail, MailState } from "@/lib/mails";
import { cn } from "@/lib/utils";

/** Le matin, la journée, le soir : une icône et une lueur. */
function moment(hour = new Date().getHours()) {
  if (hour >= 5 && hour < 11) return { Icon: Sunrise, glow: "255 214 170" };
  if (hour >= 11 && hour < 18) return { Icon: Sun, glow: "255 232 178" };
  return { Icon: Moon, glow: "150 178 255" };
}

const ROW =
  "press flex w-full cursor-pointer items-center gap-3 rounded-xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

export function Brief({
  mail,
  deals,
  onOpenMail,
  max = 4,
  className,
}: {
  mail: MailState;
  deals: DealsState;
  onOpenMail: (id: string) => void;
  /** Lignes montrées, mails à traiter compris. */
  max?: number;
  className?: string;
}) {
  const { inbox, todo, useful, ai } = mail;
  const recent = useful.filter((m) => !todo.includes(m)).slice(0, Math.max(0, max - todo.length));
  const unread = useful.filter((m) => m.unread).length;
  const connected = mail.connected !== false;
  const reading = !inbox || ai.status === "working";
  // Un jeu offert d'abord, sinon la plus forte promo.
  const deal = deals.deals?.length ? deals.deals.reduce((best, d) => (d.percent > best.percent ? d : best)) : null;
  const { Icon, glow } = moment();
  const count = todo.length || unread;
  const text =
    todo.length > 0
      ? todo.length === 1
        ? "mail attend une action de ta part"
        : "mails attendent une action de ta part"
      : unread > 0
        ? unread === 1
          ? "mail non lu"
          : "mails non lus"
        : reading
          ? "Je regarde tes mails…"
          : "Tu es à jour dans tes mails.";

  return (
    <Card className={cn("isolate gap-3 overflow-hidden rounded-2xl p-5", className)}>
      <div
        aria-hidden
        className="absolute -top-28 -right-24 -z-10 size-80 rounded-full"
        style={{ background: `radial-gradient(closest-side, rgb(${glow} / 0.15), transparent)` }}
      />
      <header className="flex shrink-0 items-center gap-3">
        <TitleIcon icon={Icon} tint={`rgb(${glow})`} />
        <h2 className="text-lg">Ton point du jour</h2>
      </header>
      {!connected ? (
        <>
          <p>Connecte ta boîte mail pour voir ici ce que tes mails attendent de toi.</p>
          <ConnectMail mail={mail} />
        </>
      ) : (
        <>
          <p className="flex shrink-0 items-center gap-3">
            {inbox && count > 0 && <span className="text-[44px] leading-[0.85] font-light tracking-[-0.04em] tabular-nums">{count}</span>}
            <span className="leading-snug">{text}</span>
          </p>
          <div className="scroll-area -mx-2 flex min-h-0 flex-1 flex-col gap-3 px-2">
            {!inbox && <Skeleton className="h-16 shrink-0 bg-secondary" />}
            <ul className="flex flex-col gap-2 empty:hidden">
              <SettleList>
                {todo.slice(0, Math.max(5, max)).map((m) => (
                  <Todo key={m.id} mail={m} state={mail} onOpen={() => onOpenMail(m.id)} />
                ))}
              </SettleList>
            </ul>
            {recent.length > 0 && (
              <section>
                <h3 className="mb-1 text-sm font-normal text-foreground/75">
                  {todo.length > 0 ? "Les autres derniers mails" : "Les derniers mails"}
                </h3>
                <ul className="-mx-2">
                  {recent.map((m) => (
                    <li key={m.id}>
                      <button type="button" onClick={() => onOpenMail(m.id)} className={cn(ROW, "px-2 py-1.5 hover:bg-secondary")}>
                        <Avatar name={m.from} address={m.address} className="size-7 text-sm" />
                        <span className="min-w-0 flex-1 truncate text-sm">
                          <span className="font-medium">{m.from}</span>
                          <span className="ml-2 text-foreground/75">{m.subject}</span>
                        </span>
                        {m.unread && <span role="img" aria-label="Non lu" className="size-2 shrink-0 rounded-full bg-primary" />}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {(ai.status !== "idle" || todo.length === 0) && <AiStatus mail={mail} className="text-sm text-foreground/75" />}
          </div>
        </>
      )}
      {deal && (
        <a
          href={deal.url}
          draggable={false}
          onClick={(e) => {
            e.preventDefault();
            openLink(deal.url);
          }}
          className={cn(ROW, "mt-auto shrink-0 rounded-none border-t border-white/10 pt-3")}
        >
          <span className="block h-10 w-16 shrink-0 overflow-hidden rounded-md bg-secondary">
            {deal.image ? (
              <img
                src={deal.image}
                alt=""
                draggable={false}
                referrerPolicy="no-referrer"
                className="size-full object-cover"
                onError={(e) => (e.currentTarget.style.visibility = "hidden")}
              />
            ) : (
              <SceneArt id={deal.id} className="size-full" />
            )}
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <strong className="block truncate font-medium">{deal.name}</strong>
            <span className="block truncate text-foreground/80">
              <strong className="mr-2 font-semibold text-ring">
                {deal.percent === 100 ? "Offert" : `${formatPrice(deal.price, deal.currency)}, -${deal.percent} %`}
              </strong>
              {formatDealEnd(deal.ends)}
            </span>
          </span>
        </a>
      )}
    </Card>
  );
}

/** Un mail à traiter : le rond le coche, le reste l'ouvre. */
function Todo({ mail, state, onOpen }: { mail: Mail; state: MailState; onOpen: () => void }) {
  const { settling, mark } = useSettle();
  const note = state.notes[mail.id];
  return (
    <SettleRow settling={settling} scene={sceneOf(mail, note)} className="control flex items-center rounded-xl">
      <CheckButton
        settling={settling}
        label={`C’est fait : ${note.action}`}
        onClick={() => {
          mark(true);
          state.markDone(mail.id, true);
          offerUndo("Mail traité", note.action ?? mail.subject, () => state.markDone(mail.id, false));
        }}
        className="ml-1.5"
      />
      <button type="button" onClick={onOpen} className={cn(ROW, "min-w-0 flex-1 py-2.5 pr-3")}>
        <span className="min-w-0 flex-1">
          <strong className={cn("line-clamp-2 leading-snug font-medium", settling && "line-through opacity-70")}>{note.action}</strong>
          <span className="block truncate text-sm text-foreground/75">{note.reason ?? mail.from}</span>
        </span>
        <Avatar name={mail.from} address={mail.address} className="size-8 text-sm" />
      </button>
    </SettleRow>
  );
}
