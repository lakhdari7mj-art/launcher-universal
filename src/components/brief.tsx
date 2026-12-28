import { ChevronRight, Moon, Sun, Sunrise } from "lucide-react";

import { AiStatus } from "@/components/ai-status";
import { Avatar } from "@/components/avatar";
import { ConnectMail } from "@/components/connect-mail";
import type { DealsState } from "@/components/deals";
import { SceneArt } from "@/components/game-art";
import { Card, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { formatDealEnd, formatPrice } from "@/lib/format";
import type { MailState } from "@/lib/mails";
import { cn } from "@/lib/utils";

/** Le matin, la journée, le soir : une icône et une lueur. */
function moment(hour = new Date().getHours()) {
  if (hour >= 5 && hour < 11) return { Icon: Sunrise, glow: "255 214 170" };
  if (hour >= 11 && hour < 18) return { Icon: Sun, glow: "255 232 178" };
  return { Icon: Moon, glow: "150 178 255" };
}

const ROW =
  "press flex w-full cursor-pointer items-center gap-3.5 rounded-xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

export function Brief({
  mail,
  deals,
  onOpenMail,
  className,
}: {
  mail: MailState;
  deals: DealsState;
  onOpenMail: (id: string) => void;
  className?: string;
}) {
  const { inbox, notes, todo, useful, ai } = mail;
  const recent = useful.filter((m) => !todo.includes(m)).slice(0, Math.max(0, 4 - todo.length));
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
    <Card className={cn("isolate gap-5 overflow-hidden rounded-2xl p-6", className)}>
      <div
        aria-hidden
        className="absolute -top-28 -right-24 -z-10 size-80 rounded-full"
        style={{ background: `radial-gradient(closest-side, rgb(${glow} / 0.15), transparent)` }}
      />
      <header className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-lg">
          <TitleIcon icon={Sunrise} tint={`rgb(${glow})`} />
          Ton point du jour
        </h2>
        <Icon aria-hidden strokeWidth={1.6} className="size-7" style={{ color: `rgb(${glow})` }} />
      </header>
      {!connected ? (
        <>
          <p className="text-lg">Connecte ta boîte mail pour voir ici ce que tes mails attendent de toi.</p>
          <ConnectMail mail={mail} />
        </>
      ) : (
        <>
          <p className="flex items-center gap-4">
            {inbox && count > 0 && <span className="text-[64px] leading-[0.85] font-light tracking-[-0.04em]">{count}</span>}
            <span className="max-w-[20ch] text-lg leading-snug">{text}</span>
          </p>
          {!inbox && <Skeleton className="h-16 bg-secondary" />}
          {todo.length > 0 && (
            <ul className="flex flex-col gap-2">
              {todo.slice(0, 3).map((m, i) => (
                <li key={m.id} className="rise" style={{ "--i": i + 1 } as React.CSSProperties}>
                  <button type="button" onClick={() => onOpenMail(m.id)} className={cn(ROW, "control group p-3")}>
                    <Avatar name={m.from} address={m.address} />
                    <span className="min-w-0 flex-1">
                      <strong className="line-clamp-2 font-semibold">{notes[m.id].action}</strong>
                      <span className="line-clamp-2 text-sm text-foreground/80">{notes[m.id].reason ?? notes[m.id].summary}</span>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-5 shrink-0 text-muted-foreground transition-[translate] duration-200 ease-out motion-safe:group-hover:translate-x-0.5"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {recent.length > 0 && (
            <section>
              <h3 className="mb-1.5 text-sm font-normal text-foreground/75">
                {todo.length > 0 ? "Les autres derniers mails" : "Les derniers mails"}
              </h3>
              <ul className="-mx-2">
                {recent.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => onOpenMail(m.id)} className={cn(ROW, "px-2 py-1.5 hover:bg-secondary")}>
                      <Avatar name={m.from} address={m.address} className="size-8 text-base" />
                      <span className="min-w-0 flex-1 truncate">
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
          {(ai.status !== "idle" || todo.length === 0) && <AiStatus mail={mail} className="text-foreground/75" />}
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
          className={cn(ROW, "mt-auto border-t border-white/10 pt-5 rounded-none")}
        >
          <span className="block h-14 w-22 shrink-0 overflow-hidden rounded-md bg-secondary">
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
            <span className="block text-foreground/80">{deal.percent === 100 ? "Offert en ce moment" : "Meilleure promo du moment"}</span>
            <strong className="block truncate text-lg leading-tight font-medium">{deal.name}</strong>
            <span className="block text-foreground/80">
              <strong className="mr-2 font-semibold text-ring">
                {deal.percent === 100 ? "Gratuit" : `${formatPrice(deal.price, deal.currency)}, -${deal.percent} %`}
              </strong>
              {formatDealEnd(deal.ends)}
            </span>
          </span>
        </a>
      )}
    </Card>
  );
}
