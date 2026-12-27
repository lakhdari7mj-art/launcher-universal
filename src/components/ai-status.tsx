import { Button } from "@/components/ui/button";
import type { MailState } from "@/lib/mails";
import { cn } from "@/lib/utils";

/** Dit où en est l'IA, et quoi faire si elle ne peut pas travailler. */
export function AiStatus({ mail: { ai, summarize }, className }: { mail: MailState; className?: string }) {
  const retry = (
    <Button variant="secondary" className="self-start" onClick={() => void summarize(true)}>
      Réessayer
    </Button>
  );
  return (
    <div aria-live="polite" className={cn("flex flex-col gap-2 text-sm", className)}>
      {ai.status === "idle" && <p>Mails lus et triés sur ton PC par Ollama. Ils n’en sortent pas.</p>}
      {ai.status === "working" && <p>Lecture de tes mails en cours, encore {ai.left}…</p>}
      {ai.status === "playing" && <p>Lecture des mails en pause pendant que tu joues. Elle reprendra à ton retour sur cette fenêtre.</p>}
      {ai.status === "ollamaClosed" && (
        <>
          <p>Ollama n’est pas ouvert. Ouvre-le pour trier et résumer tes mails.</p>
          {retry}
        </>
      )}
      {ai.status === "modelMissing" && (
        <>
          <p>
            Il manque le modèle de l’IA, environ 8 Go. Tape cette commande dans un terminal :{" "}
            <code className="font-semibold select-text">ollama pull {ai.model}</code>
          </p>
          {retry}
        </>
      )}
      {ai.status === "failed" && (
        <>
          <p>Certains mails n’ont pas pu être lus par l’IA ({ai.reason}).</p>
          {retry}
        </>
      )}
    </div>
  );
}
