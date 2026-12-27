import { Gamepad2, House, Mail, RefreshCw } from "lucide-react";
import { useState } from "react";

import { GamesTab } from "@/components/games-tab";
import { HomeTab } from "@/components/home-tab";
import { MailsTab } from "@/components/mails-tab";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatToday } from "@/lib/format";
import { useLibrary, type Game } from "@/lib/library";
import { cn } from "@/lib/utils";

export default function App() {
  const [tab, setTab] = useState("home");
  const [selected, setSelected] = useState<string | null>(null);
  const { games, drives, steamFound, loaded, loading, error, refresh, launch } = useLibrary();

  const openTab = (next: string) => {
    setTab(next);
    window.scrollTo({ top: 0 });
  };
  const openGame = (game: Game) => {
    setSelected(game.id);
    openTab("games");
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
          {formatToday()}
          <Button variant="ghost" size="icon" aria-label="Actualiser les jeux" title="Actualiser les jeux" disabled={loading} onClick={() => void refresh()}>
            <RefreshCw className={cn(loading && "animate-spin motion-reduce:animate-none")} />
          </Button>
        </div>
      </header>
      <TabsContent value="home">
        <HomeTab games={games} launch={launch} empty={empty} onOpenGame={openGame} onOpenTab={openTab} />
      </TabsContent>
      <TabsContent value="mails"><MailsTab /></TabsContent>
      <TabsContent value="games">
        <GamesTab games={games} drives={drives} launch={launch} empty={empty} selected={selected} onSelect={setSelected} />
      </TabsContent>
    </Tabs>
  );
}
