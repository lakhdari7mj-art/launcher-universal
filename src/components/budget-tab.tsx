import { CalendarDays, ChartPie, Wallet } from "lucide-react";
import { useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { ConnectMail } from "@/components/connect-mail";
import { SpendingCard } from "@/components/spending-card";
import { SubscriptionsCalendar, SubscriptionsList } from "@/components/subscriptions-view";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import type { MailState } from "@/lib/mails";
import type { Entry } from "@/lib/purchases";
import { load, store } from "@/lib/storage";
import { useWide } from "@/lib/wide";

/** Où part l'argent : les dépenses du mois ou le calendrier des prélèvements, toujours à côté des abonnements. */
export function BudgetTab({ state, onOpenMail }: { state: MailState; onOpenMail: (id: string) => void }) {
  const { inbox } = state;
  const wide = useWide();
  const [view, setView] = useState<"spending" | "calendar">(() => load("budget-view", "spending"));
  const onOpen = (entry: Entry) => (inbox?.mails.some((m) => m.id === entry.id) ? onOpenMail(entry.id) : openLink(entry.link));
  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-4 pr-6 pb-4 pl-2 xl:overflow-visible">
      <div className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-[26px]">
          <TitleIcon icon={Wallet} />
          Budget
        </h1>
        {/* Un écran très large montre les deux vues côte à côte. */}
        {state.connected !== false && !wide && (
          <Segmented
            label="Afficher"
            value={view}
            onChange={(next) => {
              store("budget-view", next);
              setView(next);
            }}
            options={[
              ["spending", <><ChartPie aria-hidden className="size-4" /> Dépenses</>],
              ["calendar", <><CalendarDays aria-hidden className="size-4" /> Prélèvements</>],
            ]}
          />
        )}
      </div>
      {state.connected === false ? (
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte mail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">L’IA de ton PC y trouvera tes dépenses et tes abonnements.</p>
          <ConnectMail mail={state} />
        </Card>
      ) : !inbox ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="flex flex-col gap-(--gap) xl:grid xl:min-h-0 xl:flex-1 xl:grid-cols-3 xl:grid-rows-[minmax(0,1fr)]">
          {(wide || view === "spending") && <SpendingCard state={state} onOpen={onOpen} className="xl:min-h-0 max-wide:xl:col-span-2" />}
          {(wide || view === "calendar") && <SubscriptionsCalendar state={state} onOpen={onOpen} />}
          <SubscriptionsList state={state} onOpen={onOpen} />
        </div>
      )}
      <AiStatus mail={state} className="text-muted-foreground" />
    </div>
  );
}
