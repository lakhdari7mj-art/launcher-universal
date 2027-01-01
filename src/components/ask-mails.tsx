import { Search, X } from "lucide-react";
import { useState } from "react";

import { AiTrouble } from "@/components/ai-trouble";
import { BorderBeam } from "@/components/effects/border-beam";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openLink } from "@/lib/deals";
import { formatMailDate, formatPrice } from "@/lib/format";
import { mailSite } from "@/lib/mail-html";
import { askMails, total, type Answer, type Reply, type Source } from "@/lib/questions";
import type { World } from "@/lib/tools";

const EXAMPLES = ["Combien j’ai dépensé en jeux ce mois-ci ?", "Où en est mon colis ?"];

/** Une question sur les mails. La réponse vient de l'IA du PC, avec les mails utilisés. */
export function AskMails({ world }: { world: World }) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);

  const ask = async (text: string) => {
    if (busy || !text.trim()) return;
    setBusy(true);
    setReply(await askMails(text, world));
    setBusy(false);
  };
  return (
    <section aria-label="Question sur tes mails" className="glass relative shrink-0 rounded-xl p-3">
      {busy && <BorderBeam size={120} />}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
      >
        <div className="relative min-w-60 flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Ta question"
            placeholder="Pose une question à tes mails"
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="pl-10.5"
          />
        </div>
        {!question &&
          !reply &&
          EXAMPLES.map((example) => (
            <Button
              key={example}
              type="button"
              variant="ghost"
              disabled={busy}
              className="text-[15px]"
              onClick={() => {
                setQuestion(example);
                void ask(example);
              }}
            >
              {example}
            </Button>
          ))}
        {question && (
          <Button type="submit" disabled={busy}>
            {busy ? "Je lis tes mails…" : "Demander"}
          </Button>
        )}
        {reply && !busy && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Fermer la réponse"
            onClick={() => {
              setReply(null);
              setQuestion("");
            }}
          >
            <X />
          </Button>
        )}
      </form>
      <div aria-live="polite" className={busy ? "opacity-50 transition-opacity duration-200" : "transition-opacity duration-200"}>
        {reply && (
          <div className="scroll-area max-h-[34vh] px-2 pt-4 pb-2 select-text">
            {reply.status === "answered" ? <Result key={JSON.stringify([reply.words, reply.found, reply.note, reply.text])} answer={reply} /> : <AiTrouble trouble={reply} />}
          </div>
        )}
      </div>
    </section>
  );
}

function Result({ answer }: { answer: Answer }) {
  const [kept, setKept] = useState(() => new Set(answer.amounts.flatMap((a, i) => (a.repeated ? [] : [i]))));
  const toggle = (i: number) => {
    const next = new Set(kept);
    if (!next.delete(i)) next.add(i);
    setKept(next);
  };
  return (
    <div className="rise flex flex-col gap-3">
      {answer.text ? (
        <p className="max-w-[75ch] text-lg">{answer.text}</p>
      ) : answer.amounts.length > 0 ? (
        <p className="text-2xl font-light tabular-nums">{formatPrice(total(answer.amounts, kept), "EUR")}</p>
      ) : (
        <p>{answer.found === 0 ? "Aucun mail trouvé." : "Aucun paiement en euros trouvé dans ces mails."}</p>
      )}
      {answer.amounts.length > 0 && (
        <ul className="flex flex-col">
          {answer.amounts.map((amount, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-3 border-t py-1.5 first:border-t-0">
              <label className="flex min-w-0 flex-1 basis-65 cursor-pointer items-center gap-3 py-1">
                <input type="checkbox" checked={kept.has(i)} onChange={() => toggle(i)} className="size-4.5 shrink-0 accent-primary" />
                <span className="min-w-0 flex-1 truncate">
                  {amount.label}
                  {amount.repeated && <span className="ml-2 text-sm text-muted-foreground">sans doute un doublon</span>}
                </span>
                <span className="tabular-nums">{formatPrice(amount.value, "EUR")}</span>
              </label>
              <SourceLink source={amount.source} />
            </li>
          ))}
        </ul>
      )}
      {answer.sources.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {answer.sources.map((source) => (
            <SourceLink key={source.id} source={source} subject />
          ))}
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        {answer.missing && `${answer.missing} n’a pas répondu : il manque peut-être des mails. `}
        {answer.note ?? (
          <>
            {answer.read < answer.found
              ? `${answer.read} mails lus sur ${answer.found} trouvés, les plus proches de ta question. `
              : `Mails lus : ${answer.read}. `}
            Mots cherchés : {answer.words.join(", ")}. L’IA peut se tromper : vérifie les mails.
          </>
        )}
      </p>
    </div>
  );
}

function SourceLink({ source, subject = false }: { source: Source; subject?: boolean }) {
  return (
    <Button
      variant="secondary"
      className="h-9 max-w-full shrink px-3 text-sm"
      title={`${source.subject}, ouvrir dans ${mailSite(source.link)}`}
      onClick={() => openLink(source.link)}
    >
      <span className="truncate">{subject ? `${source.from} : ${source.subject}` : source.from}</span>
      <span className="text-muted-foreground">{formatMailDate(source.date)}</span>
    </Button>
  );
}
