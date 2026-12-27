import { Dices, Sparkles } from "lucide-react";
import { useState } from "react";

import { BorderBeam } from "@/components/effects/border-beam";
import { GameArt } from "@/components/game-art";
import { StoreBadge } from "@/components/store-icon";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import type { Game } from "@/lib/library";
import { askTonight, type Tonight as Answer } from "@/lib/tonight";
import { load, store } from "@/lib/storage";

const TIMES = [
  ["30", "30 min"],
  ["60", "1 h"],
  ["120", "2 h"],
  ["240", "Toute la soirée"],
] as [string, string][];

const MOODS = [
  ["peu importe", "Peu importe"],
  ["se détendre, sans pression", "Détente"],
  ["de l'action et du rythme", "Action"],
  ["une bonne histoire", "Histoire"],
  ["réfléchir, construire ou planifier", "Réflexion"],
  ["jouer avec des amis", "Entre amis"],
] as [string, string][];

function Trouble({ answer }: { answer: Exclude<Answer, { status: "picked" }> }) {
  if (answer.status === "playing") return <p>Un jeu tourne en ce moment : l’IA attend que tu l’aies fermé.</p>;
  if (answer.status === "ollamaClosed") return <p>Ollama n’est pas ouvert. Ouvre-le, puis redemande.</p>;
  if (answer.status === "modelMissing")
    return (
      <p>
        Il manque le modèle de l’IA. Tape cette commande dans un terminal :{" "}
        <code className="font-semibold select-text">ollama pull {answer.model}</code>
      </p>
    );
  return <p>L’IA n’a pas pu choisir ({answer.reason}). Tu peux redemander.</p>;
}

/** Du temps, une envie, et l'IA propose jusqu'à trois jeux installés. */
export function Tonight({ games, onOpenGame }: { games: Game[]; onOpenGame: (game: Game) => void }) {
  const [time, setTime] = useState(() => load("tonight-time", "120"));
  const [mood, setMood] = useState(MOODS[0][0]);
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);

  const ask = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setAnswer(await askTonight(Number(time), mood, wish, games));
    setBusy(false);
  };
  const picks =
    answer?.status === "picked" ? answer.picks.flatMap((p) => ({ ...p, game: games.find((g) => g.id === p.id) })).filter((p) => p.game) : [];

  return (
    <Card className="gap-5">
      {busy && <BorderBeam size={140} />}
      <CardTitle>
        <Dices className="size-6 text-ring" />
        Je joue à quoi ce soir ?
      </CardTitle>
      <form className="flex flex-wrap items-center gap-3" onSubmit={(e) => void ask(e)}>
        <Segmented
          label="Temps disponible"
          value={time}
          onChange={(v) => {
            setTime(v);
            store("tonight-time", v);
          }}
          options={TIMES}
        />
        <Segmented label="Envie" value={mood} onChange={setMood} options={MOODS} />
        <Input
          aria-label="Une précision"
          placeholder="Une précision ? Par exemple : un jeu que je n’ai pas fini"
          maxLength={300}
          value={wish}
          onChange={(e) => setWish(e.target.value)}
          className="h-12 min-w-60 flex-1 basis-80 rounded-[14px]"
        />
        <Button type="submit" size="lg" className="h-12" disabled={busy}>
          <Sparkles />
          {busy ? "Je regarde tes jeux…" : picks.length > 0 ? "Autre chose" : "Choisis pour moi"}
        </Button>
      </form>
      <div aria-live="polite" className={busy ? "opacity-50 transition-opacity duration-200" : "transition-opacity duration-200"}>
        {answer && answer.status !== "picked" && <Trouble answer={answer} />}
        {picks.length > 0 && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-4">
            {picks.map(({ game, reason }, i) => (
              <button
                key={game!.id + reason}
                type="button"
                onClick={() => onOpenGame(game!)}
                style={{ "--i": i * 2 } as React.CSSProperties}
                className="rise group flex cursor-pointer flex-col overflow-hidden rounded-xl bg-white/7 text-left outline-none hover:bg-white/12 focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <span className="relative block aspect-[16/7] w-full overflow-hidden">
                  <GameArt game={game!} className="absolute inset-0 size-full motion-safe:group-hover:scale-105" />
                  <span aria-hidden className="absolute inset-0 bg-linear-to-t from-[#0a1217]/80 to-transparent" />
                  <StoreBadge store={game!.store} className="absolute top-3 right-3" />
                  <strong className="absolute inset-x-4 bottom-2.5 truncate font-heading text-xl font-semibold">{game!.name}</strong>
                </span>
                <span className="px-4 py-3">{reason}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
