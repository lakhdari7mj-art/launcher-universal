import { useAuiState } from "@assistant-ui/react";
import { Blocks, EyeOff, History, Plus, Sparkles, Trash2 } from "lucide-react";

import { ChatExperience, type ChatFactsInput, type ChatHands } from "@/components/chat-experience";
import { Button } from "@/components/ui/button";
import { Card, TitleIcon } from "@/components/ui/card";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useSkills } from "@/lib/skills";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export function ChatTab({
  chat,
  ollama,
  run,
  timer,
  onOpenGame,
  onOpenMail,
  onOpenTab,
  onOpenSkills,
  facts,
}: ChatHands & { facts: ChatFactsInput; onOpenSkills: () => void }) {
  const started = useAuiState((s) => s.thread.messages.length > 0);
  const { enabledCount, totalCount } = useSkills();
  const savedSessions = chat.sessions.filter((s) => s.messages.length > 0 || s.id === chat.activeId);

  return (
    <>
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-3 pr-6 pl-2">
        <div className="flex items-center gap-3">
          <TitleIcon icon={Sparkles} />
          <h1 className="text-[26px]">Chat IA</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Multi-conversations locales */}
          <Menu>
            <MenuTrigger asChild>
              <Button variant="secondary" className="h-9.5 px-3 text-sm" title="Changer de conversation">
                <History className="size-4! text-[#9da8ff]" />
                <span>Discussions</span>
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[11px] tabular-nums">{savedSessions.length}</span>
              </Button>
            </MenuTrigger>
            <MenuContent align="end" className="w-72">
              <p className="px-3 pt-1.5 pb-1 text-[11px] font-medium text-muted-foreground">Conversations locales</p>
              {savedSessions.map((session) => {
                const active = session.id === chat.activeId;
                return (
                  <div
                    key={session.id}
                    className={cn(
                      "flex items-center gap-1 rounded-lg pr-1",
                      active && "bg-[rgb(144_156_255/0.14)]",
                    )}
                  >
                    <MenuItem className="flex-1 truncate text-sm" onSelect={() => chat.selectSession(session.id)}>
                      <span className="min-w-0 flex-1 truncate">{session.title}</span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">{session.messages.length}</span>
                    </MenuItem>
                    {savedSessions.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Supprimer ${session.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          chat.deleteSession(session.id);
                        }}
                        className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-white/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </MenuContent>
          </Menu>

          {/* Mode Privé / Éphémère */}
          <Button
            variant="secondary"
            aria-pressed={chat.privateMode}
            title={chat.privateMode ? "Mode privé actif : rien n’est sauvegardé" : "Activer le mode privé (éphémère)"}
            className={cn(
              "h-9.5 px-3 text-sm",
              chat.privateMode && "bg-[rgb(245_190_88/0.16)] text-[#fde4ab] shadow-[inset_0_0_0_1px_rgb(245_190_88/0.35)]",
            )}
            onClick={() => {
              const next = !chat.privateMode;
              chat.setPrivateMode(next);
              toast(next ? "Mode privé activé (historique effacé)" : "Historique local réactivé", {
                tone: next ? "warning" : "success",
                duration: 2200,
              });
            }}
          >
            <EyeOff className="size-4!" />
            <span>Privé</span>
          </Button>

          {/* Catalogue Skills & MCP */}
          <Button variant="secondary" className="h-9.5 px-3 text-sm" onClick={onOpenSkills}>
            <Blocks className="size-4! text-[#9da8ff]" />
            <span>Skills</span>
            <span className="rounded-full bg-[rgb(144_156_255/0.18)] px-1.5 py-0.5 text-[11px] font-semibold text-[#cbd1ff] tabular-nums">
              {enabledCount}/{totalCount}
            </span>
          </Button>

          {started && (
            <Button
              variant="secondary"
              className="h-9.5 px-3.5 text-sm"
              onClick={() => {
                chat.newSession();
                toast("Nouvelle conversation prête", { tone: "accent" });
              }}
            >
              <Plus /> Nouvelle
            </Button>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col pr-6 pb-5 pl-2">
        <Card className="min-h-0 flex-1 gap-0 overflow-hidden border border-white/10 bg-[#0a0e18]/[0.97]! bg-none! p-0">
          <ChatExperience
            mode="page"
            chat={chat}
            ollama={ollama}
            run={run}
            timer={timer}
            onOpenGame={onOpenGame}
            onOpenMail={onOpenMail}
            onOpenTab={onOpenTab}
            facts={facts}
          />
        </Card>
      </div>
    </>
  );
}
