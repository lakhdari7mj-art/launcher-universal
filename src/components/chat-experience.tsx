import { useAuiState, type ThreadMessage } from "@assistant-ui/react";
import {
  ArrowUp,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudSun,
  Copy,
  Cpu,
  Gamepad2,
  ListTodo,
  Lock,
  Mail,
  Mic,
  MicOff,
  Monitor,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  Timer,
  VolumeX,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStickToBottomContext } from "use-stick-to-bottom";

import { ActionCards, type ActionCardContext } from "@/components/action-cards";
import { AiTrouble } from "@/components/ai-trouble";
import { Avatar } from "@/components/avatar";
import { ChatContainerContent, ChatContainerRoot, ChatContainerScrollAnchor } from "@/components/prompt-kit/chat-container";
import { Loader } from "@/components/prompt-kit/loader";
import { Message, MessageAction, MessageActions, MessageContent } from "@/components/prompt-kit/message";
import { PromptInput, PromptInputAction, PromptInputActions, PromptInputTextarea } from "@/components/prompt-kit/prompt-input";
import { PromptSuggestion } from "@/components/prompt-kit/prompt-suggestion";
import { ScrollButton } from "@/components/prompt-kit/scroll-button";
import { SystemMessage } from "@/components/prompt-kit/system-message";
import { ThinkingBar } from "@/components/prompt-kit/thinking-bar";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { confirmation, said, type Action } from "@/lib/actions";
import type { ChatState } from "@/lib/chat";
import { formatMailDate, normalize } from "@/lib/format";
import type { Game } from "@/lib/library";
import type { Mail as MailItem } from "@/lib/mails";
import type { OllamaState } from "@/lib/ollama";
import { perf, share } from "@/lib/pc";
import type { Facts } from "@/lib/tools";
import { SECTION_THEMES, type SectionId } from "@/lib/theme";
import type { TimerState } from "@/lib/timer";
import { toast } from "@/lib/toast";
import type { AiTrouble as Trouble } from "@/lib/trouble";
import { cn } from "@/lib/utils";
import { joinTranscript, useVoice } from "@/lib/voice";

export type ChatFactsInput = Facts;
export type ChatHands = {
  chat: ChatState;
  ollama: OllamaState;
  run: (action: Action) => Promise<string>;
  timer: TimerState;
  onOpenGame: (game: Game) => void;
  onOpenMail?: (id: string) => void;
  onOpenTab: (tab: SectionId) => void;
};

type CategorySpec = {
  id: string;
  label: string;
  Icon: LucideIcon;
  tint: string;
  highlight: string;
  items: string[];
};

const messageText = (msg: ThreadMessage) =>
  msg.content
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();

/**
 * Expérience de chat IA propulsée par prompt-kit (ChatContainer, PromptInput,
 * Message, Markdown + CodeBlock Shiki, PromptSuggestion, Tool, ThinkingBar,
 * Loader, SystemMessage, ScrollButton) et reliée au runtime local Ollama.
 */
export function ChatExperience({
  mode,
  chat,
  ollama,
  run,
  timer,
  onOpenGame,
  onOpenMail,
  onOpenTab,
  facts,
}: ChatHands & { mode: "page" | "drawer"; facts: ChatFactsInput }) {
  const nowPerf = perf.use().value?.at(-1) ?? null;
  const messages = useAuiState((s) => s.thread.messages);
  const isRunning = useAuiState((s) => s.thread.isRunning);
  const [input, setInput] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const compact = mode === "drawer";
  const prefixRef = useRef("");
  /** Le texte en cours vient au moins en partie du micro. */
  const dictated = useRef(false);

  const inlineVoice = useVoice({
    onComplete: (spoken) => {
      dictated.current = true;
      setInput(joinTranscript(prefixRef.current, spoken));
    },
  });

  useEffect(() => {
    if (inlineVoice.listening && inlineVoice.transcript) {
      dictated.current = true;
      setInput(joinTranscript(prefixRef.current, inlineVoice.transcript));
    }
  }, [inlineVoice.listening, inlineVoice.transcript]);

  useEffect(() => {
    if (inlineVoice.error) {
      toast(inlineVoice.error, { tone: "warning" });
    }
  }, [inlineVoice.error]);

  const toggleInlineVoice = () => {
    if (inlineVoice.listening) {
      inlineVoice.stop();
    } else {
      prefixRef.current = input.trim();
      inlineVoice.start();
    }
  };

  const sendPrompt = (text: string, spoken = false) => {
    const clean = text.trim();
    if (!clean || isRunning) return;
    if (inlineVoice.listening) inlineVoice.cancel();
    setInput("");
    dictated.current = false;
    chat.runtime.thread.append({ role: "user", content: [{ type: "text", text: clean }], metadata: { custom: { spoken } } });
  };

  const handleSubmit = () => {
    if (isRunning) return;
    sendPrompt(input, dictated.current);
  };

  const handleStop = () => {
    chat.runtime.thread.cancelRun();
  };

  const handleReload = (index: number) => {
    if (isRunning) return;
    const parentId = index > 0 ? messages[index - 1].id : null;
    chat.runtime.thread.startRun({ parentId });
  };

  const handleSaveEdit = (index: number, nextText: string) => {
    const clean = nextText.trim();
    setEditingId(null);
    if (!clean) return;
    const parentId = index > 0 ? messages[index - 1].id : null;
    chat.runtime.thread.append({ parentId, role: "user", content: [{ type: "text", text: clean }] });
  };

  return (
    <div data-section="chat" className="relative flex min-h-0 flex-1 flex-col">
      <ContextStrip facts={facts} nowPerf={nowPerf} ollama={ollama} compact={compact} onSelectPrompt={sendPrompt} disabled={isRunning} />

      <div className="relative flex min-h-0 flex-1 flex-col">
        {messages.length === 0 ? (
          <div className="scroll-area flex min-h-0 flex-1 flex-col">
            <div className={cn("mx-auto flex w-full flex-1 flex-col", compact ? "max-w-full px-4 pt-4 pb-6" : "max-w-3xl justify-center px-6 pt-6 pb-8")}>
              <Welcome facts={facts} compact={compact} onSelectPrompt={sendPrompt} />
            </div>
          </div>
        ) : (
          <ChatContainerRoot className="scroll-area flex-1">
            <AutoScrollOnNewMessage count={messages.length} />
            <ChatContainerContent
              className={cn(
                "mx-auto w-full gap-5",
                compact ? "max-w-full px-4 pt-4 pb-6" : "max-w-3xl px-6 pt-6 pb-8",
              )}
            >
              {messages.map((msg, index) => {
                const isLast = index === messages.length - 1;
                if (msg.role === "user") {
                  if (editingId === msg.id) {
                    return (
                      <EditUserMessage
                        key={msg.id}
                        initialValue={messageText(msg)}
                        onCancel={() => setEditingId(null)}
                        onSave={(next) => handleSaveEdit(index, next)}
                      />
                    );
                  }
                  return (
                    <UserRow
                      key={msg.id}
                      text={messageText(msg)}
                      compact={compact}
                      disabled={isRunning}
                      onEdit={() => setEditingId(msg.id)}
                    />
                  );
                }

                const prevPrompt = index > 0 && messages[index - 1].role === "user" ? messageText(messages[index - 1]) : "";
                return (
                  <AssistantRow
                    key={msg.id}
                    message={msg}
                    prevPrompt={prevPrompt}
                    isLast={isLast}
                    compact={compact}
                    chat={chat}
                    ollama={ollama}
                    run={run}
                    timer={timer}
                    facts={facts}
                    onOpenGame={onOpenGame}
                    onOpenMail={onOpenMail}
                    onOpenTab={onOpenTab}
                    actionCtx={{
                      games: facts.games,
                      timer,
                      run,
                      onOpenGame,
                      onOpenTab,
                      onSendPrompt: sendPrompt,
                    }}
                    onStop={handleStop}
                    onReload={() => handleReload(index)}
                  />
                );
              })}
              <ChatContainerScrollAnchor />
            </ChatContainerContent>

            <div className="pointer-events-none absolute right-4 bottom-3 z-10">
              <ScrollButton
                variant="outline"
                size="sm"
                aria-label="Aller en bas"
                title="Aller en bas"
                className="pointer-events-auto border-white/14 bg-[#151a27]/95 text-foreground hover:bg-[#1e2536]"
              />
            </div>
          </ChatContainerRoot>
        )}
      </div>

      {/* PromptInput minimaliste mat */}
      <div className={cn("mx-auto w-full shrink-0", compact ? "px-3.5 pt-2 pb-3.5" : "max-w-[50rem] px-4 pt-2 pb-5")}>
        <PromptInput
          isLoading={isRunning}
          value={input}
          onValueChange={(next) => {
            if (!next.trim()) dictated.current = false;
            setInput(next);
          }}
          onSubmit={handleSubmit}
          maxHeight={180}
          className="rounded-2xl border border-white/12 bg-[#121725] p-2 shadow-[0_0_0_1px_rgb(124_196_255/0.06)] transition-[border-color,box-shadow] duration-150 focus-within:border-white/25 focus-within:shadow-[0_0_0_3px_rgb(144_156_255/0.14)]"
        >
          <PromptInputTextarea
            aria-label="Ton message"
            placeholder="Écrire un message ou appuyer sur Alt+V…"
            maxLength={4000}
            className={cn("px-3 py-2 leading-6 text-white placeholder:text-white/40", compact ? "min-h-[38px] text-sm" : "min-h-[44px] text-[15px]")}
          />
          <PromptInputActions className="justify-between px-1.5 pt-1">
            <div className="flex min-w-0 items-center gap-1.5">
              {inlineVoice.listening ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-[rgb(144_156_255/0.16)] px-2.5 py-1 text-[11px] font-medium text-[#d4d9ff] ring-1 ring-inset ring-[rgb(144_156_255/0.35)]">
                  <span aria-hidden className="flex h-3.5 items-center gap-0.5">
                    {inlineVoice.levels.slice(1, 8).map((level, i) => (
                      <span
                        key={i}
                        className="h-full w-0.5 rounded-full bg-[#9da8ff] transition-transform duration-75 ease-out"
                        style={{ transform: `scaleY(${level.toFixed(3)})` }}
                      />
                    ))}
                  </span>
                  <span>À l’écoute…</span>
                </span>
              ) : (
                !compact && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-muted-foreground">
                    <Zap aria-hidden className="size-3 text-[#9da8ff]" />
                    Ordres système & IA locale
                  </span>
                )
              )}
              {input.length > 0 && !inlineVoice.listening && (
                <span className="px-1.5 text-[11px] text-muted-foreground/70 tabular-nums">{input.length} / 4000</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {!isRunning && (
                <PromptInputAction tooltip={inlineVoice.listening ? "Arrêter la dictée" : "Dicter au micro (Alt+V)"}>
                  <Button
                    type="button"
                    variant={inlineVoice.listening ? "default" : "ghost"}
                    size="icon"
                    onClick={toggleInlineVoice}
                    aria-pressed={inlineVoice.listening}
                    aria-label={inlineVoice.listening ? "Arrêter la dictée vocale" : "Dictée vocale"}
                    className={cn(
                      "relative size-9 rounded-full",
                      inlineVoice.listening && "bg-linear-to-br from-[#9da8ff] to-[#5ce0b8] text-[#071019]",
                    )}
                  >
                    {inlineVoice.listening && <span aria-hidden className="voice-ring pointer-events-none absolute -inset-1 rounded-full border border-[#9da8ff]/60" />}
                    {inlineVoice.supported ? <Mic className="size-4!" /> : <MicOff className="size-4! opacity-50" />}
                  </Button>
                </PromptInputAction>
              )}
              {isRunning ? (
                <PromptInputAction tooltip="Arrêter la réponse">
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={handleStop}
                    aria-label="Arrêter la réponse"
                    className="size-9 rounded-full"
                  >
                    <Square className="size-3.5! fill-current" />
                  </Button>
                </PromptInputAction>
              ) : (
                <PromptInputAction tooltip="Envoyer (Entrée)">
                  <Button
                    type="button"
                    size="icon"
                    disabled={!input.trim()}
                    onClick={handleSubmit}
                    aria-label="Envoyer"
                    className="size-8.5 rounded-full bg-white! bg-none! text-[#070b14]! shadow-none hover:bg-white/90!"
                  >
                    <ArrowUp className="size-4!" />
                  </Button>
                </PromptInputAction>
              )}
            </div>
          </PromptInputActions>
        </PromptInput>
        {!compact && (
          <p className="mt-2 flex items-center justify-between px-3 text-[11px] text-muted-foreground/65">
            <span>Entrée pour envoyer · Maj+Entrée pour un saut de ligne</span>
            <span>{chat.privateMode ? "Mode privé (éphémère)" : "Historique local sur ton PC"}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/** Ramène automatiquement la conversation en bas dès qu'un nouveau message arrive. */
function AutoScrollOnNewMessage({ count }: { count: number }) {
  const { scrollToBottom } = useStickToBottomContext();
  const prev = useRef(count);
  useEffect(() => {
    if (count > prev.current) {
      void scrollToBottom("smooth");
    }
    prev.current = count;
  }, [count, scrollToBottom]);
  return null;
}

/** Bandeau de contexte en direct (pilules PromptSuggestion cliquables). */
function ContextStrip({
  facts,
  nowPerf,
  ollama,
  compact,
  onSelectPrompt,
  disabled,
}: {
  facts: ChatFactsInput;
  nowPerf: ReturnType<typeof perf.use>["value"] extends (infer T)[] | null | undefined ? T | null : null;
  ollama: OllamaState;
  compact: boolean;
  onSelectPrompt: (prompt: string) => void;
  disabled: boolean;
}) {
  const pills = useMemo(() => {
    const out: { key: string; Icon: LucideIcon; tint: string; text: string; prompt: string }[] = [];
    if (nowPerf) {
      const ram = Math.round(share(nowPerf.memoryUsed, nowPerf.memoryTotal));
      out.push({
        key: "pc",
        Icon: Cpu,
        tint: SECTION_THEMES.pc.accent,
        text: `CPU ${Math.round(nowPerf.cpu)} % · RAM ${ram} %`,
        prompt: "Analyse l’état actuel de mon PC et dis-moi ce qui consomme le plus.",
      });
    }
    if (facts.mail.connected) {
      const todoCount = facts.mail.todo.length;
      const unreadCount = facts.mail.useful.filter((m) => m.unread).length;
      out.push({
        key: "mails",
        Icon: Mail,
        tint: SECTION_THEMES.mails.accent,
        text: todoCount > 0 ? `${todoCount} à traiter` : `${unreadCount} non lu${unreadCount > 1 ? "s" : ""}`,
        prompt: "Résume mes derniers mails importants et ce que je dois faire en priorité.",
      });
    }
    if (facts.agenda.length > 0) {
      out.push({
        key: "agenda",
        Icon: CalendarDays,
        tint: SECTION_THEMES.planning.accent,
        text: `${facts.agenda.length} événement${facts.agenda.length > 1 ? "s" : ""}`,
        prompt: "Qu’est-ce qui est prévu dans mon agenda et mon planning cette semaine ?",
      });
    }
    if (facts.games.length > 0) {
      out.push({
        key: "games",
        Icon: Gamepad2,
        tint: SECTION_THEMES.games.accent,
        text: `${facts.games.length} jeu${facts.games.length > 1 ? "x" : ""}`,
        prompt: "À quels jeux installés je n’ai pas joué depuis longtemps ?",
      });
    }
    if (!compact && facts.weather.weather && facts.weather.city) {
      out.push({
        key: "weather",
        Icon: CloudSun,
        tint: SECTION_THEMES.home.accent,
        text: `${Math.round(facts.weather.weather.temperature)}° ${facts.weather.city.name}`,
        prompt: "Quel temps va-t-il faire ces prochains jours ?",
      });
    }
    return out;
  }, [facts, nowPerf, compact]);

  const { status } = ollama;
  const models = status.installed.length > 0 ? status.installed : [status.activeModel];

  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1.5 border-b border-white/7",
        compact ? "flex-wrap px-4 py-2.5" : "overflow-x-auto px-6 py-3 [scrollbar-width:none]",
      )}
    >
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            title={status.online ? `Ollama en ligne · Modèle ${status.activeModel}` : "Ollama hors ligne — cliquer pour vérifier"}
            onClick={() => void ollama.refresh()}
            className="press inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[rgb(144_156_255/0.14)] px-2.5 text-[11px] font-medium text-[#cbd1ff] ring-1 ring-inset ring-[rgb(144_156_255/0.28)] outline-none hover:bg-[rgb(144_156_255/0.22)] focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden
              className={cn("size-1.5 rounded-full", status.online ? "bg-[#5ce0b8]" : "bg-[#f8c96b]")}
            />
            <span className="max-w-[14ch] truncate font-mono">{status.activeModel}</span>
            <ChevronDown aria-hidden className="size-3 opacity-75" />
          </button>
        </MenuTrigger>
        <MenuContent align="start" className="w-60">
          <p className="px-3 pt-1.5 pb-1 text-[11px] font-medium text-muted-foreground">
            {status.online ? "Modèles Ollama locaux" : "Ollama semble arrêté"}
          </p>
          {models.map((model) => {
            const active = model === status.activeModel;
            const inVram = status.loaded.includes(model);
            return (
              <MenuItem
                key={model}
                onSelect={() => {
                  void ollama.selectModel(model).then(() => toast(`Modèle IA : ${model}`, { tone: "success", duration: 2000 }));
                }}
              >
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">{model}</span>
                {inVram && <span className="rounded-full bg-[rgb(76_214_174/0.16)] px-1.5 py-0.5 text-[10px] text-[#8ef0d2]">VRAM</span>}
                {active && <Check className="size-4 text-[#9da8ff]" />}
              </MenuItem>
            );
          })}
        </MenuContent>
      </Menu>
      <span className="sr-only">
        <Lock /> Local
      </span>
      {pills.map(({ key, Icon, tint, text, prompt }) => (
        <PromptSuggestion
          key={key}
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onSelectPrompt(prompt)}
          title={`Demander : ${prompt}`}
          className="h-7 shrink-0 gap-1.5 border-white/8 bg-white/[0.04] px-2.5 text-[11px] font-medium text-foreground/80 hover:bg-white/[0.09] hover:text-foreground"
        >
          <Icon aria-hidden className="size-3! shrink-0" style={{ color: tint }} />
          <span className="whitespace-nowrap tabular-nums">{text}</span>
        </PromptSuggestion>
      ))}
    </div>
  );
}

/** Accueil interactif façon prompt-kit : catégories filtrables + suggestions surlignées + ordres rapides. */
function Welcome({
  facts,
  compact,
  onSelectPrompt,
}: {
  facts: ChatFactsInput;
  compact: boolean;
  onSelectPrompt: (prompt: string) => void;
}) {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const topGame = facts.games[0]?.name;
  const todoCount = facts.mail.todo.length;

  const categories = useMemo<CategorySpec[]>(
    () => [
      {
        id: "planning",
        label: "Planning & Mails",
        Icon: ListTodo,
        tint: SECTION_THEMES.planning.accent,
        highlight: "cette semaine",
        items: [
          todoCount > 0
            ? `Résume mes ${todoCount} mails à traiter en priorité cette semaine`
            : "Qu’est-ce que je dois faire cette semaine ?",
          "Quels sont mes prochains rendez-vous et colis attendus cette semaine ?",
          "Est-ce que j’ai des paiements ou factures à régler bientôt ?",
        ],
      },
      {
        id: "pc",
        label: "PC & Perf",
        Icon: Monitor,
        tint: SECTION_THEMES.pc.accent,
        highlight: "mon PC",
        items: [
          "Qu’est-ce qui utilise le plus mon PC en ce moment ?",
          "Est-ce que la température et la mémoire de mon PC sont normales ?",
          "Combien d’espace disque reste-t-il sur mon PC ?",
        ],
      },
      {
        id: "games",
        label: "Jeux & Promos",
        Icon: Gamepad2,
        tint: SECTION_THEMES.games.accent,
        highlight: "jeux",
        items: [
          "À quels jeux installés je n’ai pas joué depuis longtemps ?",
          "Propose-moi un de mes jeux pour une session rapide ce soir",
          "Quelles sont les meilleures promos jeux du moment ?",
        ],
      },
      {
        id: "orders",
        label: "Ordres rapides",
        Icon: Zap,
        tint: SECTION_THEMES.chat.accent,
        highlight: "Mets",
        items: [
          "Mets un minuteur de 20 minutes",
          "Coupe le son",
          "Mets la musique en pause",
          ...(topGame ? [`Lance ${topGame}`] : []),
        ],
      },
    ],
    [todoCount, topGame],
  );

  const selectedCat = categories.find((c) => c.id === activeCategory) ?? null;

  const quickOrders = useMemo(() => {
    const items: { Icon: LucideIcon; label: string; prompt: string }[] = [
      { Icon: Timer, label: "Minuteur 20 min", prompt: "Mets un minuteur de 20 minutes" },
      { Icon: VolumeX, label: "Couper le son", prompt: "Coupe le son" },
      { Icon: Pause, label: "Pause musique", prompt: "Mets la musique en pause" },
    ];
    if (topGame) items.unshift({ Icon: Play, label: `Lancer ${topGame}`, prompt: `Lance ${topGame}` });
    return items.slice(0, compact ? 3 : 4);
  }, [topGame, compact]);

  return (
    <div className="my-auto flex w-full flex-col gap-5 py-2">
      <div className="flex items-center gap-3.5">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[rgb(144_156_255/0.16)] text-[#c3caff] ring-1 ring-inset ring-[rgb(144_156_255/0.32)]"
        >
          <Sparkles strokeWidth={1.7} className="size-5.5" />
        </span>
        <div>
          <h2 className={cn("font-medium tracking-[-0.02em] text-balance", compact ? "text-xl" : "text-[clamp(26px,2.8vw,34px)]")}>
            Comment puis-je t’aider ?
          </h2>
          <p className="text-sm text-muted-foreground">
            Propulsé par Ollama sur ton PC · pose une question ou exécute un ordre système.
          </p>
        </div>
      </div>

      {/* Pilules de catégories PromptSuggestion */}
      <div className="flex flex-wrap gap-2">
        {categories.map(({ id, label, Icon, tint }) => {
          const active = activeCategory === id;
          return (
            <PromptSuggestion
              key={id}
              variant={active ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveCategory(active ? null : id)}
              className={cn(
                "h-9 gap-2 px-3.5 text-xs font-medium",
                active
                  ? "bg-none bg-[rgb(144_156_255/0.24)] text-[#dde1ff] shadow-[inset_0_0_0_1px_rgb(144_156_255/0.45)]"
                  : "border-white/10 bg-white/[0.04] text-foreground/85 hover:bg-white/[0.08]",
              )}
            >
              <Icon aria-hidden className="size-3.5!" style={{ color: active ? "#dde1ff" : tint }} />
              {label}
            </PromptSuggestion>
          );
        })}
      </div>

      {/* Liste de suggestions filtrées avec surlignage PromptSuggestion, ou cartes par défaut */}
      {selectedCat ? (
        <div className="tile flex flex-col gap-1 rounded-2xl p-2">
          {selectedCat.items.map((item) => (
            <PromptSuggestion
              key={item}
              highlight={selectedCat.highlight}
              onClick={() => onSelectPrompt(item)}
              className="h-auto min-h-10 rounded-xl px-3 py-2 text-left text-sm whitespace-normal hover:bg-white/[0.07]"
            >
              {item}
            </PromptSuggestion>
          ))}
        </div>
      ) : (
        <div className={cn("grid gap-2.5", compact ? "grid-cols-1" : "sm:grid-cols-3")}>
          {categories.slice(0, 3).map(({ id, label, Icon, tint, items }) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectPrompt(items[0])}
              className="tile press flex cursor-pointer flex-col items-start gap-3 rounded-2xl p-4 text-left outline-none hover:bg-[#191f2d] focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className="grid size-8.5 place-items-center rounded-xl"
                style={{
                  color: tint,
                  backgroundColor: `color-mix(in srgb, ${tint} 14%, transparent)`,
                  boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${tint} 24%, transparent)`,
                }}
              >
                <Icon strokeWidth={1.75} className="size-4.5" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{items[0]}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Chips d'ordres rapides */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground/75">Actions en 1 clic :</span>
        {quickOrders.map(({ Icon, label, prompt }) => (
          <PromptSuggestion
            key={prompt}
            variant="outline"
            size="sm"
            onClick={() => onSelectPrompt(prompt)}
            className="h-8 gap-1.5 border-white/10 bg-white/[0.04] px-3 text-xs text-foreground/85 hover:bg-white/[0.09]"
          >
            <Icon aria-hidden className="size-3.5! text-[#9da8ff]" />
            <span className="max-w-[20ch] truncate">{label}</span>
          </PromptSuggestion>
        ))}
      </div>
    </div>
  );
}

function UserRow({
  text,
  compact,
  disabled,
  onEdit,
}: {
  text: string;
  compact: boolean;
  disabled: boolean;
  onEdit: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        toast("Message copié", { tone: "success", duration: 1800 });
        window.setTimeout(() => setCopied(false), 1600);
      },
      () => {},
    );
  };

  return (
    <Message className="group/message flex-col items-stretch gap-1">
      <MessageContent
        className={cn(
          "w-full rounded-xl bg-white/[0.06] leading-relaxed whitespace-pre-wrap text-white/95 ring-1 ring-inset ring-white/[0.06] [overflow-wrap:anywhere]",
          compact ? "px-3.5 py-2.5 text-[13.5px]" : "px-4 py-3 text-[15px]",
        )}
      >
        {text}
      </MessageContent>
      <MessageActions className="justify-end gap-0.5 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/message:opacity-100">
        <MessageAction tooltip={copied ? "Copié" : "Copier"}>
          <Button variant="ghost" size="icon" onClick={copy} aria-label="Copier" className="size-7.5 rounded-lg">
            {copied ? <Check className="size-3.5! text-[#5ce0b8]" /> : <Copy className="size-3.5!" />}
          </Button>
        </MessageAction>
        <MessageAction tooltip="Modifier la question">
          <Button
            variant="ghost"
            size="icon"
            disabled={disabled}
            onClick={onEdit}
            aria-label="Modifier la question"
            className="size-7.5 rounded-lg"
          >
            <Pencil className="size-3.5!" />
          </Button>
        </MessageAction>
      </MessageActions>
    </Message>
  );
}

function EditUserMessage({
  initialValue,
  onCancel,
  onSave,
}: {
  initialValue: string;
  onCancel: () => void;
  onSave: (text: string) => void;
}) {
  const [draft, setDraft] = useState(initialValue);
  return (
    <PromptInput
      value={draft}
      onValueChange={setDraft}
      onSubmit={() => onSave(draft)}
      className="field w-full rounded-2xl border-[#9da8ff]/40 bg-[#0d1019] p-2"
    >
      <PromptInputTextarea aria-label="Modifier la question" autoFocus className="min-h-[44px] px-2.5 py-1.5 text-sm" />
      <PromptInputActions className="justify-end pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="button" size="sm" disabled={!draft.trim()} onClick={() => onSave(draft)}>
          Envoyer
        </Button>
      </PromptInputActions>
    </PromptInput>
  );
}

function AssistantRow({
  message,
  prevPrompt,
  isLast,
  compact,
  chat,
  ollama,
  run,
  timer,
  facts,
  onOpenGame,
  onOpenMail,
  onOpenTab,
  actionCtx,
  onStop,
  onReload,
}: ChatHands & {
  message: ThreadMessage;
  prevPrompt: string;
  isLast: boolean;
  compact: boolean;
  facts: ChatFactsInput;
  actionCtx: ActionCardContext;
  onStop: () => void;
  onReload: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const text = messageText(message);
  const custom = (message.metadata?.custom ?? {}) as {
    acted?: boolean;
    ask?: Action[];
    actions?: Action[];
    step?: string | null;
    trouble?: Trouble;
  };
  const acted = custom.acted === true;
  const ask = custom.ask;
  const executedActions = custom.actions;
  const trouble = custom.trouble;
  const streaming = message.status?.type === "running";
  const waiting = streaming && text.length === 0;
  const stopped = message.status?.type === "incomplete" && message.status.reason === "cancelled";

  const hasCards = Boolean(executedActions && executedActions.length > 0);
  // Si toutes les actions ont renvoyé leur phrase standard, la carte dédiée suffit (pas de doublon verbeux).
  const expectedStandard = hasCards ? executedActions!.map(said).join("\n\n") : "";
  const showText = !waiting && text.length > 0 && (!hasCards || Boolean(ask) || text !== expectedStandard);

  const relatedMails = useMemo(() => {
    if (waiting || !text || !onOpenMail) return [];
    const mails = facts.mail.inbox?.mails;
    if (!mails?.length) return [];
    const combined = normalize(`${prevPrompt} ${text}`);
    const asksMail = /\b(mails?|emails?|e-mails?|messages?|boite|recus?|expediteur|non lus?)\b/.test(combined);
    if (!asksMail) return [];

    const replyNorm = normalize(text);
    const seen = new Set<string>();
    const hits: MailItem[] = [];
    for (const m of mails) {
      if (hits.length >= 3) break;
      const fromNorm = normalize(m.from);
      const subjNorm = normalize(m.subject);
      const matchesFrom = fromNorm.length >= 3 && replyNorm.includes(fromNorm);
      const matchesSubj = subjNorm.length >= 10 && replyNorm.includes(subjNorm.slice(0, 18));
      if ((matchesFrom || matchesSubj) && !seen.has(m.id)) {
        seen.add(m.id);
        hits.push(m);
      }
    }
    if (hits.length === 0 && /\bdern\w*\s+mails?\b/i.test(prevPrompt)) {
      hits.push(mails[0]);
    }
    return hits;
  }, [waiting, text, prevPrompt, facts.mail.inbox, onOpenMail]);

  const copy = () => {
    if (!text) return;
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        toast("Réponse copiée", { tone: "success", duration: 1800 });
        window.setTimeout(() => setCopied(false), 1600);
      },
      () => {},
    );
  };

  return (
    <Message className="group/message flex-col items-stretch border-b border-white/[0.06] pb-4 last:border-b-0 last:pb-0">
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 pl-1">
        {waiting ? (
          <WaitingThinking key={custom.step ?? ""} step={custom.step ?? null} onStop={onStop} />
        ) : hasCards ? (
          <ActionCards actions={executedActions!} ctx={actionCtx} />
        ) : null}

        {showText && (
          <MessageContent
            markdown
            className={cn(
              "answer rounded-none bg-transparent p-0 leading-relaxed text-white/85",
              compact ? "text-[13.5px]" : "text-[15px]",
            )}
          >
            {text}
          </MessageContent>
        )}

        {relatedMails.length > 0 && onOpenMail && (
          <div className="flex flex-col gap-2 pt-0.5">
            {relatedMails.map((m, i) => {
              const summary = facts.mail.notes[m.id]?.summary ?? m.body.replace(/\s+/g, " ").trim().slice(0, 180);
              return (
                <motion.button
                  key={m.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: i * 0.05, ease: [0.23, 1, 0.32, 1] }}
                  onClick={() => onOpenMail(m.id)}
                  className="press group flex w-full cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.045] p-3 text-left outline-none transition-colors hover:border-[#7ab5ff]/40 hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar name={m.from} className="mt-0.5 size-9 shrink-0 text-sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <strong className="flex min-w-0 items-center gap-1.5 truncate text-[13.5px] font-semibold text-white">
                        {m.unread && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[#7ab5ff]" />}
                        <span className="truncate">{m.from}</span>
                      </strong>
                      <span className="shrink-0 text-[11px] text-white/50 tabular-nums">{formatMailDate(m.date)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs font-medium text-white/88">{m.subject}</span>
                    {summary && (
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-white/58">{summary}</span>
                    )}
                    <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#7ab5ff] group-hover:underline">
                      <Mail aria-hidden className="size-3" />
                      <span>Ouvrir le mail</span>
                      <ChevronRight aria-hidden className="size-3 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </div>
        )}

        {ask && ask.length > 0 && (
          <ConfirmAction
            id={message.id}
            isLast={isLast}
            actions={ask}
            chat={chat}
            ollama={ollama}
            run={run}
            timer={timer}
            onOpenGame={onOpenGame}
            onOpenTab={onOpenTab}
          />
        )}

        {stopped && (
          <SystemMessage variant="action" fill className="py-1.5 text-xs text-muted-foreground">
            Réponse arrêtée.
          </SystemMessage>
        )}

        {trouble && (
          <SystemMessage variant="error" fill role="alert">
            <AiTrouble trouble={trouble} />
          </SystemMessage>
        )}

        {!streaming && text.length > 0 && (
          <MessageActions
            className={cn(
              "-ml-1.5 gap-0.5 transition-opacity duration-150 focus-within:opacity-100 group-hover/message:opacity-100",
              isLast ? "opacity-100" : "opacity-0",
            )}
          >
            <MessageAction tooltip={copied ? "Copié" : "Copier la réponse"}>
              <Button variant="ghost" size="icon" onClick={copy} aria-label="Copier" className="size-7.5 rounded-lg">
                {copied ? <Check className="size-3.5! text-[#5ce0b8]" /> : <Copy className="size-3.5!" />}
              </Button>
            </MessageAction>
            {!acted && (
              <MessageAction tooltip="Refaire la réponse">
                <Button variant="ghost" size="icon" onClick={onReload} aria-label="Refaire la réponse" className="size-7.5 rounded-lg">
                  <RefreshCw className="size-3.5!" />
                </Button>
              </MessageAction>
            )}
          </MessageActions>
        )}
      </div>
    </Message>
  );
}

/** Barre de réflexion prompt-kit (Loader wave + ThinkingBar TextShimmer). */
/** `step` : ce que l'outil en cours fait, comme « Je lis tes mails… ». */
function WaitingThinking({ step, onStop }: { step: string | null; onStop: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const label = `${step ?? "Je réfléchis…"}${seconds >= 3 ? ` (${seconds} s)` : ""}`;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.035] px-3.5 py-2.5">
      <Loader variant="wave" size="sm" />
      <ThinkingBar text={label} onStop={onStop} stopLabel="Arrêter" className="min-w-0 flex-1 text-sm" />
    </div>
  );
}

/** Confirmation d'action sensible avec SystemMessage de prompt-kit. */
function ConfirmAction({
  id,
  isLast,
  actions,
  chat,
  run,
}: ChatHands & { id: string; isLast: boolean; actions: Action[] }) {
  const button = (actions.length === 1 && confirmation(actions[0])?.button) || "Oui";
  const answer = chat.answers[id];

  if (answer) {
    return (
      <SystemMessage
        variant="action"
        fill
        icon={<CheckCircle2 className="size-4 text-[#5ce0b8]" />}
        className="border-[rgb(76_214_174/0.28)] bg-[rgb(76_214_174/0.09)] text-[#9ef5db]"
      >
        {answer.replace(/\*\*/g, "")}
      </SystemMessage>
    );
  }

  if (!isLast) {
    return (
      <SystemMessage variant="action" fill className="text-muted-foreground">
        Sans réponse, aucune action n’a été exécutée.
      </SystemMessage>
    );
  }

  return (
    <SystemMessage
      variant="warning"
      fill
      icon={<ShieldAlert className="size-4 text-[#f8c96b]" />}
      className="flex-wrap gap-3 py-2.5 pr-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-medium">Confirmation requise avant exécution</span>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="bg-[#f8c96b] bg-none text-[#1a1306] shadow-none hover:brightness-105"
            onClick={() => {
              chat.answer(id, "Un instant…");
              void (async () => {
                const texts: string[] = [];
                for (const action of actions) texts.push(await run(action));
                chat.answer(id, texts.join(" "));
              })();
            }}
          >
            {button}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => chat.answer(id, "D’accord, je ne fais rien.")}>
            Annuler
          </Button>
        </div>
      </div>
    </SystemMessage>
  );
}
