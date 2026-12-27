import { Gamepad2, House, Mail, RefreshCw } from "lucide-react";
import { isTauri } from "@tauri-apps/api/core";
import { motion, MotionConfig } from "motion/react";
import { useEffect, useState } from "react";

import { Ambiance } from "@/components/effects/ambiance";
import { Glider } from "@/components/effects/glider";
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

const TABS = [
  ["home", "Home", House],
  ["mails", "Mails", Mail],
  ["games", "Games", Gamepad2],
] as const;

export default function App() {
  const [tab, setTab] = useState("home");
  // L'onglet arrive du côté où il se trouve dans la barre.
  const [from, setFrom] = useState(0);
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
    const place = (value: string) => TABS.findIndex(([v]) => v === value);
    setFrom(Math.sign(place(next) - place(tab)) * 28);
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

  // Fenêtre en arrière-plan, donc aussi pendant un jeu : plus aucune animation.
  useEffect(() => {
    const update = () => document.documentElement.classList.toggle("asleep", document.hidden || !document.hasFocus());
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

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
        <Button variant="secondary" onClick={() => void refresh()}>
          Chercher à nouveau
        </Button>
      </Card>
    ) : (
      <Skeleton className="min-h-[430px] flex-[999_1_560px]" />
    );

  return (
    <MotionConfig reducedMotion="user">
      <Tabs
        value={tab}
        style={{ "--from": `${from}px` } as React.CSSProperties}
        onValueChange={openTab}
        className="mx-auto max-w-[1400px] px-4 pt-4 pb-10 sm:px-10"
      >
        <Ambiance game={(tab === "games" && games.find((g) => g.id === selected)) || games[0]} />
        <motion.header
          layoutRoot
          className="nav-glass glass-blur sticky top-3 z-40 flex flex-wrap items-center justify-between gap-x-4 rounded-2xl p-1.5"
        >
          <TabsList aria-label="Onglets">
            {TABS.map(([value, label, Icon]) => (
              <TabsTrigger key={value} value={value}>
                {tab === value && <Glider group="tab" radius={14} className="absolute! bg-foreground" />}
                <Icon />
                <span>{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="flex items-center gap-2 pl-3 text-foreground/80">
            <span className="hidden md:inline">
              {!isTauri() && "Aperçu, données fictives. "}
              {formatToday()}
            </span>
            <Button variant="ghost" size="icon" aria-label="Actualiser" title="Actualiser" disabled={loading} onClick={refreshAll}>
              <RefreshCw className={cn(loading && "animate-spin motion-reduce:animate-none")} />
            </Button>
          </div>
        </motion.header>
        <TabsContent value="home">
          <HomeTab
            games={games}
            launch={play}
            empty={empty}
            mail={mail}
            deals={deals}
            onOpenGame={openGame}
            onOpenMail={showMail}
            onOpenTab={openTab}
          />
        </TabsContent>
        <TabsContent value="mails">
          <MailsTab mail={mail} selected={openMail} onSelect={setOpenMail} />
        </TabsContent>
        <TabsContent value="games">
          <GamesTab games={games} drives={drives} deals={deals} launch={play} empty={empty} selected={selected} onSelect={setSelected} />
        </TabsContent>
      </Tabs>
    </MotionConfig>
  );
}
