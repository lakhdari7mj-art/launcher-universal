import { ActionBarPrimitive, AuiIf, BranchPickerPrimitive, ComposerPrimitive, MessagePrimitive, ThreadPrimitive, useAuiState } from "@assistant-ui/react";
import { MarkdownTextPrimitive } from "@assistant-ui/react-markdown";
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Copy, Gamepad2, ListTodo, Monitor, Pencil, Plus, RefreshCw, Sparkles, Square } from "lucide-react";
import { useContext, useEffect, useState } from "react";
import remarkGfm from "remark-gfm";

import { AiTrouble } from "@/components/ai-trouble";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirmation, said, type Action } from "@/lib/actions";
import { describe, type ChatState, type Facts } from "@/lib/chat";
import { Running } from "@/lib/motion";
import { perf, programs } from "@/lib/pc";
import type { AiTrouble as Trouble } from "@/lib/trouble";

const IDEAS = [
  [ListTodo, "Qu’est-ce que je dois faire cette semaine ?"],
  [Monitor, "Qu’est-ce qui ralentit mon PC ?"],
  [Gamepad2, "À quels jeux je n’ai pas joué depuis longtemps ?"],
] as const;

type Hands = { chat: ChatState; run: (action: Action) => Promise<string> };

export function ChatTab({ chat, run, facts }: Hands & { facts: Omit<Facts, "now" | "perf" | "programs"> }) {
  const now = perf.use().value?.at(-1) ?? null;
  const running = programs.use().value;
  const started = useAuiState((s) => s.thread.messages.length > 0);
  // Une nouvelle question part avec ce que l'app affiche à cet instant.
  useEffect(() => {
    chat.facts.current = () => describe({ ...facts, now: new Date(), perf: now, programs: running });
  });
  return (
    <>
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-3 pr-6 pl-2">
        <h1 className="text-[28px]">Chat</h1>
        {started && (
          <Button variant="secondary" onClick={() => chat.runtime.thread.reset()}>
            <Plus /> Nouvelle conversation
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col pr-6 pb-5 pl-2">
        <Card className="min-h-0 flex-1 gap-0 overflow-hidden p-0 [--glow:50%_115%]">
          <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
            <ThreadPrimitive.Viewport className="scroll-area flex min-h-0 flex-1 flex-col px-6 pt-7">
              <AuiIf condition={(s) => s.thread.isEmpty}>
                <Welcome game={facts.games[0]?.name} />
              </AuiIf>
              <div role="log" aria-label="Conversation" className="mx-auto flex w-full max-w-3xl flex-col gap-3 pb-8 select-text empty:hidden">
                <ThreadPrimitive.Messages>
                  {({ message }) => (message.composer.isEditing ? <EditMessage /> : message.role === "user" ? <UserMessage /> : <AssistantMessage chat={chat} run={run} />)}
                </ThreadPrimitive.Messages>
              </div>
              <ThreadPrimitive.ViewportFooter className="pointer-events-none sticky bottom-0 mt-auto flex justify-center pb-3">
                <ThreadPrimitive.ScrollToBottom asChild>
                  <Button variant="secondary" size="icon" aria-label="Aller en bas" title="Aller en bas" className="pointer-events-auto rounded-full bg-popover disabled:invisible">
                    <ArrowDown />
                  </Button>
                </ThreadPrimitive.ScrollToBottom>
              </ThreadPrimitive.ViewportFooter>
            </ThreadPrimitive.Viewport>
            <Composer />
          </ThreadPrimitive.Root>
        </Card>
      </div>
    </>
  );
}

function Welcome({ game }: { game?: string }) {
  return (
    <div className="m-auto w-full max-w-3xl py-4">
      <h2 className="text-[clamp(30px,3.4vw,44px)] font-light tracking-[-0.025em] text-balance">Qu’est-ce que tu veux savoir ?</h2>
      <p className="mt-3 max-w-[58ch] text-muted-foreground">
        L’IA tourne sur ton PC et connaît tes jeux, tes derniers mails et l’état du PC. La conversation n’en sort pas, et s’efface quand tu fermes l’app.
      </p>
      <p className="mt-3 max-w-[58ch]">
        Tu peux aussi lui donner un ordre : « coupe le son », « mets un minuteur de 20 minutes »{game && <> ou « lance {game} »</>}.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-3">
        {IDEAS.map(([Icon, idea]) => (
          <li key={idea}>
            <ThreadPrimitive.Suggestion
              prompt={idea}
              send
              className="tile press flex h-full w-full cursor-pointer flex-col gap-5 rounded-xl p-5 text-left outline-none hover:bg-[#1a242b] focus-visible:ring-[3px] focus-visible:ring-ring max-sm:flex-row max-sm:items-center"
            >
              <Icon aria-hidden strokeWidth={1.4} className="size-7 shrink-0 text-ring" />
              {idea}
            </ThreadPrimitive.Suggestion>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Un petit bouton sous un message. */
const TOOL =
  "press grid size-8 cursor-pointer place-items-center rounded-sm text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4";
/** Visible sur le dernier message, ou quand on passe sur un autre. */
const TOOLS = "flex items-center gap-0.5 transition-opacity duration-150 focus-within:opacity-100 group-hover/message:opacity-100 group-data-[old]/message:opacity-0 group-data-[old]/message:focus-within:opacity-100 group-data-[old]/message:group-hover/message:opacity-100";

function Tools({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <ActionBarPrimitive.Root hideWhenRunning className={`${TOOLS} ${className}`}>
      <ActionBarPrimitive.Copy className={TOOL} aria-label="Copier" title="Copier">
        <AuiIf condition={(s) => s.message.isCopied}>
          <Check />
        </AuiIf>
        <AuiIf condition={(s) => !s.message.isCopied}>
          <Copy />
        </AuiIf>
      </ActionBarPrimitive.Copy>
      {children}
      <BranchPickerPrimitive.Root hideWhenSingleBranch className="flex items-center text-sm text-muted-foreground tabular-nums">
        <BranchPickerPrimitive.Previous className={TOOL} aria-label="Version précédente" title="Version précédente">
          <ChevronLeft />
        </BranchPickerPrimitive.Previous>
        <span>
          <BranchPickerPrimitive.Number /> sur <BranchPickerPrimitive.Count />
        </span>
        <BranchPickerPrimitive.Next className={TOOL} aria-label="Version suivante" title="Version suivante">
          <ChevronRight />
        </BranchPickerPrimitive.Next>
      </BranchPickerPrimitive.Root>
    </ActionBarPrimitive.Root>
  );
}

function UserMessage() {
  const old = useAuiState((s) => s.message.index < s.thread.messages.length - 2);
  return (
    <MessagePrimitive.Root data-old={old || undefined} className="group/message flex flex-col items-end gap-1">
      <div className="control-on max-w-[85%] rounded-2xl rounded-br-md px-4.5 py-3 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        <MessagePrimitive.Parts />
      </div>
      <Tools>
        <ActionBarPrimitive.Edit className={TOOL} aria-label="Modifier la question" title="Modifier la question">
          <Pencil />
        </ActionBarPrimitive.Edit>
      </Tools>
    </MessagePrimitive.Root>
  );
}

function EditMessage() {
  return (
    <ComposerPrimitive.Root className="field flex w-full flex-col gap-2 rounded-2xl p-2 focus-within:ring-[3px] focus-within:ring-ring">
      <ComposerPrimitive.Input aria-label="Modifier la question" autoFocus maxRows={8} className="w-full resize-none bg-transparent px-3 py-2.5 leading-6 outline-none" />
      <div className="flex justify-end gap-2">
        <ComposerPrimitive.Cancel asChild>
          <Button variant="ghost">Annuler</Button>
        </ComposerPrimitive.Cancel>
        <ComposerPrimitive.Send asChild>
          <Button>Envoyer</Button>
        </ComposerPrimitive.Send>
      </div>
    </ComposerPrimitive.Root>
  );
}

/** Éteindre, redémarrer… : rien ne se fait sans ce oui. */
function Confirm({ action, chat, run }: Hands & { action: Action }) {
  const id = useAuiState((s) => s.message.id);
  const last = useAuiState((s) => s.message.isLast);
  const button = confirmation(action)?.button;
  const answer = chat.answers[id];
  if (answer) return <p role="status">{answer}</p>;
  if (!last) return <p className="text-sm text-muted-foreground">Sans réponse, rien n’a été fait.</p>;
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      <Button
        onClick={() => {
          chat.answer(id, said(action));
          void run(action).then((text) => chat.answer(id, text));
        }}
      >
        {button}
      </Button>
      <Button variant="secondary" onClick={() => chat.answer(id, "D’accord, je ne fais rien.")}>
        Annuler
      </Button>
    </div>
  );
}

function AssistantMessage(hands: Hands) {
  const acted = useAuiState((s) => s.message.metadata.custom.acted === true);
  const ask = useAuiState((s) => s.message.metadata.custom.ask as Action | undefined);
  const old = useAuiState((s) => !s.message.isLast);
  const trouble = useAuiState((s) => s.message.metadata.custom.trouble as Trouble | undefined);
  const waiting = useAuiState((s) => s.message.status?.type === "running" && !s.message.content.some((p) => p.type === "text" && p.text));
  const stopped = useAuiState((s) => s.message.status?.type === "incomplete" && s.message.status.reason === "cancelled");
  return (
    <MessagePrimitive.Root data-old={old || undefined} className="group/message flex gap-4">
      <span className="tile grid size-9 shrink-0 place-items-center rounded-full">
        <Sparkles aria-hidden strokeWidth={1.5} className="size-4.5 text-ring" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1.5 leading-relaxed [overflow-wrap:anywhere]">
        {waiting ? <Waiting /> : <MessagePrimitive.Parts components={{ Text: Answer }} />}
        {ask && <Confirm action={ask} {...hands} />}
        {stopped && <p className="text-sm text-muted-foreground">Réponse arrêtée.</p>}
        {trouble && (
          <div role="alert" className="text-foreground/85">
            <AiTrouble trouble={trouble} />
          </div>
        )}
        <Tools className="-ml-2">
          {/* Refaire un ordre l'exécuterait une seconde fois. */}
          {!acted && (
            <ActionBarPrimitive.Reload className={TOOL} aria-label="Refaire la réponse" title="Refaire la réponse">
              <RefreshCw />
            </ActionBarPrimitive.Reload>
          )}
        </Tools>
      </div>
    </MessagePrimitive.Root>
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

/**
 * Ni lien ni image : un mail piégé pourrait souffler à l'IA une adresse qui emporte des données.
 * Le HTML d'une réponse n'est jamais interprété.
 */
const SAFE = { a: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>, img: () => null };

function Answer() {
  const smooth = useContext(Running);
  return <MarkdownTextPrimitive smooth={smooth} remarkPlugins={[remarkGfm]} components={SAFE} className="answer" />;
}

function Composer() {
  return (
    <ComposerPrimitive.Root className="mx-auto w-full max-w-[52rem] shrink-0 px-4 pb-5">
      <div className="field flex items-end gap-2 rounded-2xl p-2 focus-within:ring-[3px] focus-within:ring-ring">
        <ComposerPrimitive.Input
          aria-label="Ton message"
          placeholder="Pose une question ou donne un ordre"
          autoFocus
          rows={1}
          maxRows={6}
          maxLength={4000}
          addAttachmentOnPaste={false}
          className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 leading-6 outline-none select-text placeholder:text-muted-foreground"
        />
        <AuiIf condition={(s) => s.thread.isRunning}>
          <ComposerPrimitive.Cancel asChild>
            <Button variant="secondary" size="icon" className="rounded-xl" aria-label="Arrêter la réponse" title="Arrêter la réponse">
              <Square className="fill-current" />
            </Button>
          </ComposerPrimitive.Cancel>
        </AuiIf>
        <AuiIf condition={(s) => !s.thread.isRunning}>
          <ComposerPrimitive.Send asChild>
            <Button size="icon" className="rounded-xl" aria-label="Envoyer" title="Envoyer">
              <ArrowUp className="size-5!" />
            </Button>
          </ComposerPrimitive.Send>
        </AuiIf>
      </div>
    </ComposerPrimitive.Root>
  );
}
