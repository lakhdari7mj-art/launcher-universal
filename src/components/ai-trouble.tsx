import type { AiTrouble as Trouble } from "@/lib/trouble";

/** Pourquoi l'IA n'a pas répondu, et quoi faire. */
export function AiTrouble({ trouble }: { trouble: Trouble }) {
  if (trouble.status === "playing") return <p>Un jeu tourne en ce moment : l’IA attend que tu l’aies fermé.</p>;
  if (trouble.status === "ollamaClosed") return <p>Ollama n’est pas ouvert. Ouvre-le, puis redemande.</p>;
  if (trouble.status === "modelMissing")
    return (
      <p>
        Il manque le modèle de l’IA. Tape cette commande dans un terminal :{" "}
        <code className="font-semibold select-text">ollama pull {trouble.model}</code>
      </p>
    );
  return <p>L’IA n’a pas pu répondre ({trouble.reason}). Tu peux redemander.</p>;
}
