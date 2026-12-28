import { ArrowUp, Gamepad2, ListTodo, Monitor, Plus, Sparkles, Square } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { AiTrouble } from "@/components/ai-trouble";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { blocks, describe, type ChatState, type Facts, type Message } from "@/lib/chat";
import { perf, programs } from "@/lib/pc";

const IDEAS = [
  [ListTodo, "Qu’est-ce que je dois faire cette semaine ?"],
  [Monitor, "Qu’est-ce qui ralentit mon PC ?"],
  [Gamepad2, "À quels jeux je n’ai pas joué depuis longtemps ?"],
] as const;

/** À cette distance du bas, la personne suit la réponse : l'affichage la suit aussi. */
const NEAR = 80;

export function ChatTab({ chat, facts }: { chat: ChatState; facts: Omit<Facts, "now" | "perf" | "programs"> }) {
  const { messages, busy } = chat;
  const now = perf.use().value?.at(-1) ?? null;
  const running = programs.use().value;
  const list = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const send = (text: string) => {
    following.current = true;
    void chat.send(text, describe({ ...facts, now: new Date(), perf: now, programs: running }));
  };
  useLayoutEffect(() => {
    if (following.current) list.current?.scrollTo(0, list.current.scrollHeight);
  }, [messages]);

  return (
    <>
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-3 pr-6 pl-2">
        <h1 className="text-[28px]">Chat</h1>
        {messages.length > 0 && (
          <Button variant="secondary" onClick={chat.clear}>
            <Plus /> Nouvelle conversation
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col pr-6 pb-5 pl-2">
        <Card className="min-h-0 flex-1 gap-0 overflow-hidden p-0 [--glow:50%_115%]">
          {messages.length === 0 ? (
            <div className="scroll-area flex min-h-0 flex-1 flex-col px-6 py-8">
              <div className="m-auto w-full max-w-3xl">
                <h2 className="text-[clamp(30px,3.4vw,44px)] font-light tracking-[-0.025em] text-balance">Qu’est-ce que tu veux savoir ?</h2>
                <p className="mt-3 max-w-[58ch] text-muted-foreground">
                  L’IA tourne sur ton PC et connaît tes jeux, tes derniers mails et l’état du PC. La conversation n’en sort pas, et s’efface quand tu fermes l’app.
                </p>
                <ul className="mt-8 grid gap-4 sm:grid-cols-3">
                  {IDEAS.map(([Icon, idea]) => (
                    <li key={idea}>
                      <button
                        type="button"
                        onClick={() => send(idea)}
                        className="tile press flex h-full w-full cursor-pointer flex-col gap-5 rounded-xl p-5 text-left outline-none hover:bg-[#1a242b] focus-visible:ring-[3px] focus-visible:ring-ring max-sm:flex-row max-sm:items-center"
                      >
                        <Icon aria-hidden strokeWidth={1.4} className="size-7 shrink-0 text-ring" />
                        {idea}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div
              ref={list}
              onScroll={(e) => {
                const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
                following.current = scrollHeight - scrollTop - clientHeight < NEAR;
              }}
              className="scroll-area min-h-0 flex-1 px-6 py-7"
            >
              <div role="log" aria-label="Conversation" aria-busy={busy} className="mx-auto flex max-w-3xl flex-col gap-7 select-text">
                {messages.map((m, i) => (
                  <Line key={m.id} message={m} waiting={busy && i === messages.length - 1} />
                ))}
              </div>
            </div>
          )}
          <Composer busy={busy} send={send} stop={chat.stop} />
        </Card>
      </div>
    </>
  );
}

function Line({ message: { role, content, trouble }, waiting }: { message: Message; waiting: boolean }) {
  if (role === "user")
    return <p className="control-on max-w-[85%] self-end rounded-2xl rounded-br-md px-4.5 py-3 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{content}</p>;
  return (
    <div className="flex gap-4">
      <span className="tile grid size-9 shrink-0 place-items-center rounded-full">
        <Sparkles aria-hidden strokeWidth={1.5} className="size-4.5 text-ring" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1.5 leading-relaxed [overflow-wrap:anywhere]">
        {blocks(content).map((block, i) =>
          block.kind === "code" ? (
            <pre key={i} className="field overflow-x-auto rounded-lg p-4 text-sm">
              {block.lines.join("\n")}
            </pre>
          ) : block.kind === "text" ? (
            <p key={i} className="whitespace-pre-line">
              <Rich text={block.lines.join("\n")} />
            </p>
          ) : (
            <ul key={i} className={block.kind === "numbers" ? "list-decimal space-y-1.5 pl-6" : "list-disc space-y-1.5 pl-6 marker:text-live"}>
              {block.lines.map((line, n) => (
                <li key={n} className="pl-1">
                  <Rich text={line} />
                </li>
              ))}
            </ul>
          ),
        )}
        {waiting && !content && <Waiting />}
        {!waiting && !content && !trouble && <p className="text-muted-foreground">Réponse arrêtée.</p>}
        {trouble && (
          <div role="alert" className="text-foreground/85">
            <AiTrouble trouble={trouble} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Le premier message charge le modèle, ce qui peut durer : le dire évite de croire à une panne. */
function Waiting() {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLong(true), 4000);
    return () => window.clearTimeout(timer);
  }, []);
  return <p className="animate-pulse text-muted-foreground motion-reduce:animate-none">{long ? "Je charge le modèle, le premier message est plus long…" : "Je réfléchis…"}</p>;
}

/** Le gras et le code. Le texte n'est jamais lu comme du HTML. */
function Rich({ text }: { text: string }) {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).map((part, i) =>
    i % 2 === 0 ? (
      part
    ) : part[0] === "`" ? (
      <code key={i} className="rounded bg-white/10 px-1.5 py-0.5 text-[0.92em]">
        {part.slice(1, -1)}
      </code>
    ) : (
      <strong key={i} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ),
  );
}

function Composer({ busy, send, stop }: { busy: boolean; send: (text: string) => void; stop: () => void }) {
  const [text, setText] = useState("");
  const submit = () => {
    if (busy || !text.trim()) return;
    send(text);
    setText("");
  };
  return (
    <form
      className="mx-auto w-full max-w-[52rem] shrink-0 px-4 pb-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="field flex items-end gap-2 rounded-2xl p-2 focus-within:ring-[3px] focus-within:ring-ring">
        <textarea
          aria-label="Ton message"
          placeholder="Écris ton message"
          autoFocus
          rows={1}
          maxLength={4000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Entrée envoie, Maj + Entrée va à la ligne. Un accent en cours de saisie n'envoie rien.
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            submit();
          }}
          className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 leading-6 outline-none select-text placeholder:text-muted-foreground"
        />
        {busy ? (
          <Button type="button" variant="secondary" size="icon" className="rounded-xl" aria-label="Arrêter la réponse" title="Arrêter la réponse" onClick={stop}>
            <Square className="fill-current" />
          </Button>
        ) : (
          <Button type="submit" size="icon" className="rounded-xl" aria-label="Envoyer" title="Envoyer" disabled={!text.trim()}>
            <ArrowUp className="size-5!" />
          </Button>
        )}
      </div>
    </form>
  );
}
