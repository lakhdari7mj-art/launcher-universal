/** Pourquoi l'IA n'a pas répondu. */
export type AiTrouble =
  { status: "playing" } | { status: "ollamaClosed" } | { status: "modelMissing"; model: string } | { status: "failed"; reason: string };
