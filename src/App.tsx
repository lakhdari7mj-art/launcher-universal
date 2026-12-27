import { Gamepad2, House, Mail, RefreshCw } from "lucide-react";
import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";

import { GamesTab } from "@/components/games-tab";
import { HomeTab } from "@/components/home-tab";
import { MailsTab } from "@/components/mails-tab";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDeals } from "@/lib/deals";
import { formatToday } from "@/lib/format";
import { useLibrary, type Game } from "@/lib/library";
import { useMails } from "@/lib/mails";
import { cn } from "@/lib/utils";

export default function App() {
  const [tab, setTab] = useState("home");
  const [selected, setSelected] = useState<string | null>(null);
  const [openMail, setOpenMail] = useState<string | null>(null);
  const { games, drives, steamFound, loaded, loading, error, refresh, launch } = useLibrary();
  // Même si la lecture des jeux échoue, les promos et les mails s'affichent.
  const ready = loaded || error !== null;
  const deals = useDeals(ready);
  const mail = useMails(ready);

  const play = (game: Game) => {
    mail.pause();
    return launch(game);
  };
  const refreshAll = () => {
    void refresh();
    void deals.refresh();
    void mail.refresh();
  };

  const openTab = (next: string) => {
    setTab(next);
    window.scrollTo({ top: 0 });
  };
  const openGame = (game: Game) => {
    setSelected(game.id);
    openTab("games");
  };

  const showMail = (id: string) => {
    setOpenMail(id);
    openTab("mails");
  };

  const empty =
    loaded || error ? (
      <Card className="min-h-[430px] flex-[999_1_560px] items-start justify-center">
        <CardTitle>{error ? "La lecture de tes jeux a échoué" : "Aucun jeu trouvé"}</CardTitle>
        <p className="max-w-[60ch] text-muted-foreground">
          {error ??
            (steamFound
              ? "Steam est installé, mais aucun jeu Steam ou Xbox n’a été trouvé."
              : "Steam n’a pas été trouvé sur ce PC, et aucun jeu Xbox non plus.")}
        </p>
        <Button variant="secondary" onClick={() => void refresh()}>Chercher à nouveau</Button>
      </Card>
    ) : (
      <Skeleton className="min-h-[430px] flex-[999_1_560px]" />
    );

  return (
    <Tabs value={tab} onValueChange={openTab} className="mx-auto max-w-[1400px] px-4 pt-7 pb-10 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <TabsList aria-label="Onglets">
          <TabsTrigger value="home"><House />Home</TabsTrigger>
          <TabsTrigger value="mails"><Mail />Mails</TabsTrigger>
          <TabsTrigger value="games"><Gamepad2 />Games</TabsTrigger>
        </TabsList>
        <div className="flex items-center gap-2 text-muted-foreground">
          {!isTauri() && "Aperçu avec des données fictives. "}
          {formatToday()}
          <Button variant="ghost" size="icon" aria-label="Actualiser" title="Actualiser" disabled={loading} onClick={refreshAll}>
            <RefreshCw className={cn(loading && "animate-spin motion-reduce:animate-none")} />
          </Button>
        </div>
      </header>
      <TabsContent value="home">
        <HomeTab games={games} launch={play} empty={empty} mail={mail} deals={deals} onOpenGame={openGame} onOpenMail={showMail} onOpenTab={openTab} />
      </TabsContent>
      <TabsContent value="mails"><MailsTab mail={mail} selected={openMail} onSelect={setOpenMail} /></TabsContent>
      <TabsContent value="games">
        <GamesTab games={games} drives={drives} deals={deals} launch={play} empty={empty} selected={selected} onSelect={setSelected} />
      </TabsContent>
    </Tabs>
  );
}
