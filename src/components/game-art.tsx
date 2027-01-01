import { useEffect, useRef, useState } from "react";

import { framing } from "@/lib/focus";
import { gameCover, gameImage, gamePortrait, gameThumb, type Game, type Portrait } from "@/lib/library";
import { cn } from "@/lib/utils";

type Scene = { sky: string; sun: [number, number, number, string]; layers: [string, string][] };

/** Dessins de secours, pour les jeux sans image sur le PC. */
const SCENES: Scene[] = [
  {
    sky: "#f2a48c",
    sun: [560, 150, 78, "#fff0d6"],
    layers: [
      ["M0 300L130 170L230 250L360 110L500 260L620 190L800 310V420H0Z", "#a7586a"],
      ["M250 300V170L270 140L290 170V220H330V150L352 112L374 150V300Z", "#4b2745"],
      ["M0 330C160 260 260 300 400 290S660 350 800 290V420H0Z", "#2a1734"],
    ],
  },
  {
    sky: "#1d2350",
    sun: [590, 190, 130, "#e58f5a"],
    layers: [
      ["M0 360C200 300 600 300 800 360V420H0Z", "#3b4686"],
      ["M180 250L320 190L420 200L440 220L320 262L220 280Z", "#dfe6f5"],
      ["M0 390C250 345 550 345 800 390V420H0Z", "#11163a"],
    ],
  },
  {
    sky: "#f6cf5f",
    sun: [180, 120, 60, "#fff6d2"],
    layers: [
      ["M0 250L200 180L380 250L560 160L800 260V420H0Z", "#d9813c"],
      ["M330 310L370 268H480L530 304L590 312V344H310V318Z", "#c22f2f"],
      ["M0 340C240 330 520 350 800 332V420H0Z", "#5b3226"],
    ],
  },
  {
    sky: "#bfe3ea",
    sun: [640, 100, 52, "#fff3b8"],
    layers: [
      ["M0 270C150 200 300 260 420 220S680 210 800 260V420H0Z", "#8fc27a"],
      ["M300 310V210L380 150L460 210V310Z", "#d96a4a"],
      ["M0 320C200 290 560 300 800 310V420H0Z", "#4d8a4a"],
    ],
  },
  {
    sky: "#8d3b3b",
    sun: [400, 190, 120, "#f3c08a"],
    layers: [
      ["M0 290L180 210L330 280L520 200L800 290V420H0Z", "#642633"],
      ["M340 330V190H360V170H380V190H400V120L420 90L440 120V190H460V170H480V190H500V330Z", "#2d1420"],
      ["M0 340L800 310V420H0Z", "#1d0d17"],
    ],
  },
  {
    sky: "#2f9cae",
    sun: [400, 40, 110, "#a8e6e0"],
    layers: [
      ["M0 330C120 230 180 350 300 300S560 250 800 330V420H0Z", "#1f7488"],
      ["M300 220C340 165 470 165 510 215L570 175V270L510 232C470 280 340 280 300 220Z", "#ffd166"],
      ["M0 380C160 330 260 390 420 360S700 340 800 380V420H0Z", "#134a5c"],
    ],
  },
  {
    sky: "#d8dee2",
    sun: [200, 130, 50, "#ffffff"],
    layers: [
      ["M0 230H120V150H220V200H320V110H430V210H560V130H680V220H800V420H0Z", "#9aa9b4"],
      ["M470 330V190L500 160H540L560 190V330Z", "#e2553d"],
      ["M0 330H800V420H0Z", "#39454f"],
    ],
  },
  {
    sky: "#23365c",
    sun: [610, 110, 46, "#f4f7ff"],
    layers: [
      ["M0 280L160 150L300 270L440 130L620 280L800 200V420H0Z", "#5f82b0"],
      ["M330 330L390 230L450 330Z", "#f2a43c"],
      ["M0 330C220 290 520 345 800 310V420H0Z", "#e4edf6"],
    ],
  },
];

export function sceneFor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return SCENES[(hash >>> 7) % SCENES.length];
}

/** `hero` : grande image large. `tall` : image en hauteur, pour une carte. */
export function GameArt({ game, hero = false, tall = false, className }: { game: Game; hero?: boolean; tall?: boolean; className?: string }) {
  // L'image est rangée avec son jeu, pour ne jamais montrer celle du jeu précédent.
  const [image, setImage] = useState<{ id: string; url: string | null } | null>(null);
  useEffect(() => {
    let current = true;
    void (tall ? gameCover(game.id) : hero ? gameImage(game.id, true) : gameThumb(game.id)).then((url) => current && setImage({ id: game.id, url }));
    return () => {
      current = false;
    };
  }, [game.id, hero, tall]);

  const ready = image?.id === game.id ? image : null;
  if (!ready) return <div aria-hidden className={cn("bg-secondary", className)} />;
  if (ready.url)
    return (
      <img
        src={ready.url}
        alt=""
        draggable={false}
        onError={() => setImage({ id: game.id, url: null })}
        className={cn("object-cover transition-[opacity,scale] duration-300 ease-out starting:opacity-0", className)}
      />
    );
  return <SceneArt id={game.id} className={className} />;
}

/** L'image de fond d'une grande carte. Plus haute que large, elle montre l'image large centrée sur son sujet, ou la jaquette si elle est plus nette. */
export function HeroArt({ game }: { game: Game }) {
  const box = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<number | null>(null);
  useEffect(() => {
    const seen = new ResizeObserver(([entry]) => setFrame(entry.contentRect.width / Math.max(1, entry.contentRect.height)));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  const upright = frame !== null && frame < 0.95;
  const [portrait, setPortrait] = useState<Portrait | null | undefined>();
  const [shape, setShape] = useState<number | null>(null);
  useEffect(() => {
    if (!upright) return;
    let current = true;
    void gamePortrait(game.id).then((p) => current && setPortrait(p));
    return () => {
      current = false;
    };
  }, [game.id, upright]);
  return (
    <div ref={box} className="size-full">
      {upright && portrait ? (
        <img
          src={portrait.url}
          alt=""
          draggable={false}
          onLoad={(e) => setShape(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
          onError={() => setPortrait(null)}
          className="size-full object-cover transition-opacity duration-300 ease-out starting:opacity-0"
          style={{ objectPosition: `${shape === null ? 50 : framing(portrait.focus, shape, frame)}% 50%` }}
        />
      ) : (
        // Rien tant que l'image se choisit, plutôt qu'une image remplacée aussitôt.
        frame !== null && !(upright && portrait === undefined) && <GameArt game={game} hero className="size-full" />
      )}
    </div>
  );
}

/** Dessin de secours. */
export function SceneArt({ id, className }: { id: string; className?: string }) {
  const { sky, sun, layers } = sceneFor(id);
  return (
    <svg viewBox="0 0 800 420" preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
      <rect width="800" height="420" fill={sky} />
      <circle cx={sun[0]} cy={sun[1]} r={sun[2]} fill={sun[3]} />
      {layers.map(([d, fill]) => (
        <path key={d} d={d} fill={fill} />
      ))}
    </svg>
  );
}
