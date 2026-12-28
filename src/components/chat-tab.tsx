import { useAuiState } from "@assistant-ui/react";
import { Plus, Sparkles } from "lucide-react";

import { ChatExperience, type ChatFactsInput, type ChatHands } from "@/components/chat-experience";
import { Button } from "@/components/ui/button";
import { Card, TitleIcon } from "@/components/ui/card";
import { toast } from "@/lib/toast";

export function ChatTab({ chat, run, timer, onOpenGame, onOpenTab, facts }: ChatHands & { facts: ChatFactsInput }) {
  const started = useAuiState((s) => s.thread.messages.length > 0);

  return (
    <>
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-3 pr-6 pl-2">
        <div className="flex items-center gap-3">
          <TitleIcon icon={Sparkles} />
          <h1 className="text-[26px]">Chat IA</h1>
        </div>
        {started && (
          <Button
            variant="secondary"
            className="h-9.5 px-3.5 text-sm"
            onClick={() => {
              chat.runtime.thread.reset();
              toast("Nouvelle conversation prête", { tone: "accent" });
            }}
          >
            <Plus /> Nouvelle conversation
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col pr-6 pb-5 pl-2">
        <Card className="min-h-0 flex-1 gap-0 overflow-hidden p-0 [--glow:50%_115%]">
          <ChatExperience mode="page" chat={chat} run={run} timer={timer} onOpenGame={onOpenGame} onOpenTab={onOpenTab} facts={facts} />
        </Card>
      </div>
    </>
  );
}
