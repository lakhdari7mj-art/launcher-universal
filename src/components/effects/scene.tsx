import "./scene.css";

import type { ReactNode } from "react";

import type { Note } from "@/lib/mails";
import { tasksOf, type Kind, type Origin } from "@/lib/planning";
import { cn } from "@/lib/utils";

/** Ce que la personne vient de valider : à chaque geste son dessin. */
export type SceneKind = Kind | "mail";

/** Le temps d'une scène. La ligne s'en va juste après (`settle.tsx`), et `scene.css` compte dessus. */
export const SCENE_MS = 1150;

/** Un mail qui demande de payer montre un paiement, un mail ordinaire son enveloppe. */
export function sceneOf(mail: Origin, note: Note): SceneKind {
  const kind = tasksOf(mail, note)[0]?.kind ?? "other";
  return kind === "other" ? "mail" : kind;
}

const TICK = "M0 5l4.2 4.2L13 0";
const Tick = ({ x, y, className }: { x: number; y: number; className?: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={TICK} pathLength="1" className={cn("scene-line", className)} fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

const SCENES: Record<SceneKind, { word: string; color: string; art: ReactNode }> = {
  // Le carton se pose sur le paillasson, se referme et reçoit son scotch.
  parcel: {
    word: "Livré",
    color: "#ffd98a",
    art: (
      <>
        <rect x="26" y="56" width="68" height="4" rx="2" fill="#4a5a66" />
        <g className="parcel-dust" fill="#8797a3">
          <circle cx="38" cy="53" r="3" />
          <circle cx="82" cy="53" r="3" />
        </g>
        <g className="parcel-box">
          <rect x="41" y="27" width="38" height="29" rx="2.5" fill="#d9b27c" />
          <path d="M41 45h38v8.500a2.5 2.5 0 0 1-2.5 2.500h-33a2.5 2.5 0 0 1-2.5-2.500z" fill="#b98f5b" opacity=".45" />
          <rect x="41" y="23.5" width="19" height="4.5" rx="1.5" fill="#f0cf9c" className="parcel-left" />
          <rect x="60" y="23.5" width="19" height="4.5" rx="1.5" fill="#e6c18a" className="parcel-right" />
          <rect x="56.5" y="23.5" width="7" height="13" rx="1" fill="#fff3da" className="parcel-tape" />
          <Tick x={53.5} y={42} className="parcel-tick" />
        </g>
      </>
    ),
  },
  // La carte s'approche du terminal, l'écran passe au vert, le ticket sort.
  payment: {
    word: "Payé",
    color: "#9fe0b4",
    art: (
      <>
        <rect x="71" y="2" width="20" height="24" rx="1.5" fill="#f3f7f9" className="pay-ticket" />
        <rect x="65" y="16" width="32" height="44" rx="5" fill="#33424d" />
        <rect x="70" y="21" width="22" height="14" rx="2.5" fill="#1b252c" />
        <rect x="70" y="21" width="22" height="14" rx="2.5" fill="#5ce0b8" className="pay-ok" />
        <Tick x={74.5} y={23.5} className="pay-tick" />
        <g fill="#7b8d99">
          {[72, 81, 90].map((x) => [42, 48, 54].map((y) => <circle key={`${x} ${y}`} cx={x} cy={y} r="1.7" />))}
        </g>
        <g fill="none" stroke="#9fe0b4" strokeWidth="2" strokeLinecap="round" className="pay-waves">
          <path d="M56 24a9 9 0 0 1 0 11" />
          <path d="M60 21a14 14 0 0 1 0 17" />
        </g>
        <g className="pay-card">
          <rect x="16" y="19" width="36" height="24" rx="3.5" fill="#9fe0b4" />
          <rect x="16" y="24" width="36" height="5" fill="#2b6b4a" />
          <rect x="20" y="34" width="8" height="5" rx="1.2" fill="#f4e3a9" />
        </g>
      </>
    ),
  },
  // La page du jour se détache et s'envole.
  appointment: {
    word: "Passé",
    color: "#b9b6ff",
    art: (
      <>
        <rect x="40" y="10" width="40" height="46" rx="5" fill="#eceaff" />
        <Tick x={53.5} y={34} className="day-tick" />
        <g className="day-page">
          <path d="M40 20h40v31a5 5 0 0 1-5 5H45a5 5 0 0 1-5-5z" fill="#fff" />
          <g fill="#a9a5ea">
            {[46, 55.5, 65].map((x) => [27, 35, 43].map((y) => <rect key={`${x} ${y}`} x={x} y={y} width="6.5" height="5" rx="1.3" />))}
          </g>
        </g>
        <path d="M45 8h30a5 5 0 0 1 5 5v8H40v-8a5 5 0 0 1 5-5z" fill="#8d87ee" />
        <g stroke="#eceaff" strokeWidth="2.6" strokeLinecap="round">
          <path d="M50 5v7M70 5v7" />
        </g>
      </>
    ),
  },
  // La lettre rentre, l'enveloppe se ferme et part.
  mail: {
    word: "Traité",
    color: "#8fd3f0",
    art: (
      <>
        <g stroke="#8fd3f0" strokeWidth="2.2" strokeLinecap="round" className="mail-wind">
          <path d="M34 32h18M28 40h20M36 48h12" />
        </g>
        <g className="mail-fly">
          <rect x="38" y="26" width="44" height="30" rx="3" fill="#5fa9ca" />
          <path d="M39 27l21-17 21 17z" fill="#5fa9ca" className="mail-open" />
          <g className="mail-letter">
            <rect x="43" y="8" width="34" height="30" rx="2" fill="#fff" />
            <path d="M48 15h24M48 20.500h18" stroke="#a8bcc8" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          <path d="M38 28l22 15 22-15v25a3 3 0 0 1-3 3H41a3 3 0 0 1-3-3z" fill="#a9def5" />
          <path d="M38.5 26.500h43L62 43a3.2 3.2 0 0 1-4 0z" fill="#cdeefc" className="mail-shut" />
        </g>
      </>
    ),
  },
  // L'avion en papier décolle.
  reply: {
    word: "Répondu",
    color: "#f5a9d0",
    art: (
      <>
        <path d="M14 54c18 3 30-2 38-12s20-20 40-26" pathLength="1" fill="none" stroke="#f5a9d0" strokeWidth="2.2" strokeLinecap="round" className="scene-line plane-trail" />
        <g className="plane">
          <path d="M44 34l36-16-13 32-8-11z" fill="#ffd9eb" />
          <path d="M80 18L59 39l1 11 5-5.500z" fill="#e987b9" />
          <path d="M44 34l36-16-21 21z" fill="#fff" />
        </g>
      </>
    ),
  },
  // La signature se trace, le tampon tombe.
  paperwork: {
    word: "Réglé",
    color: "#8fd3f0",
    art: (
      <>
        <rect x="38" y="4" width="42" height="56" rx="3.5" fill="#f6fafc" />
        <path d="M45 13h20M45 20h28M45 27h24" stroke="#b4c5cf" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M45 48c3-9 6-9 5-2s4 3 6-2 3 4 7 0" pathLength="1" fill="none" stroke="#2f6f93" strokeWidth="2.2" strokeLinecap="round" className="scene-line paper-sign" />
        <g className="paper-stamp">
          <circle cx="77" cy="43" r="12" fill="#5ce0b8" />
          <circle cx="77" cy="43" r="9.2" fill="none" stroke="#06231a" strokeOpacity=".45" strokeWidth="1.3" />
          <Tick x={70.5} y={38.5} />
        </g>
      </>
    ),
  },
  // Une tâche simple : le rond se ferme, la coche se trace, quelques éclats.
  other: {
    word: "Fait",
    color: "#5ce0b8",
    art: (
      <>
        <circle cx="60" cy="32" r="19" pathLength="1" fill="none" stroke="#5ce0b8" strokeWidth="3.5" strokeLinecap="round" transform="rotate(-90 60 32)" className="scene-line task-ring" />
        <circle cx="60" cy="32" r="19" fill="#5ce0b8" className="task-fill" />
        <g transform="translate(50 25) scale(1.55)">
          <path d={TICK} pathLength="1" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="scene-line task-tick" />
        </g>
        <g stroke="#5ce0b8" strokeWidth="3" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (
            <g key={turn} transform={`rotate(${turn} 60 32)`}>
              <path d="M60 8V4" className="task-spark" />
            </g>
          ))}
        </g>
      </>
    ),
  },
};

/** Se joue par-dessus la ligne validée. `leaves` : la ligne s'en va avec ; sinon la scène s'efface et la ligne reste. */
export function Scene({ kind, leaves }: { kind: SceneKind; leaves: boolean }) {
  const { word, color, art } = SCENES[kind];
  return (
    <span aria-hidden className={cn("scene", !leaves && "scene-fades")}>
      <svg viewBox="12 0 92 64">{art}</svg>
      <span className="scene-word" style={{ color }}>
        {word}
      </span>
    </span>
  );
}
