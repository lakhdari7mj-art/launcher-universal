"use client";

import { CheckCircle, ChevronDown, Loader2, Settings, XCircle } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

export type ToolPart = {
  type: string;
  state: "input-streaming" | "input-available" | "output-available" | "output-error";
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  toolCallId?: string;
  errorText?: string;
};

export type ToolProps = {
  toolPart: ToolPart;
  defaultOpen?: boolean;
  className?: string;
};

const Tool = ({ toolPart, defaultOpen = false, className }: ToolProps) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const { state, input, output, toolCallId } = toolPart;

  const getStateIcon = () => {
    switch (state) {
      case "input-streaming":
        return <Loader2 className="size-4 animate-spin text-[#7ab5ff]" />;
      case "input-available":
        return <Settings className="size-4 text-[#f8c96b]" />;
      case "output-available":
        return <CheckCircle className="size-4 text-[#5ce0b8]" />;
      case "output-error":
        return <XCircle className="size-4 text-destructive" />;
      default:
        return <Settings className="size-4 text-muted-foreground" />;
    }
  };

  const getStateBadge = () => {
    const base = "rounded-full px-2 py-0.5 text-[11px] font-medium";
    switch (state) {
      case "input-streaming":
        return <span className={cn(base, "bg-[rgb(106_168_255/0.16)] text-[#9fc7ff]")}>En cours</span>;
      case "input-available":
        return <span className={cn(base, "bg-[rgb(245_190_88/0.16)] text-[#fde4ab]")}>Prêt</span>;
      case "output-available":
        return <span className={cn(base, "bg-[rgb(76_214_174/0.16)] text-[#8ef0d2]")}>Exécuté</span>;
      case "output-error":
        return <span className={cn(base, "bg-destructive/15 text-destructive")}>Erreur</span>;
      default:
        return <span className={cn(base, "bg-white/10 text-muted-foreground")}>En attente</span>;
    }
  };

  const formatValue = (value: unknown): string => {
    if (value === null) return "null";
    if (value === undefined) return "undefined";
    if (typeof value === "string") return value;
    if (typeof value === "object") return JSON.stringify(value, null, 2);
    return String(value);
  };

  const hasDetails = Boolean((input && Object.keys(input).length > 0) || output || toolPart.errorText || toolCallId);

  return (
    <div className={cn("overflow-hidden rounded-xl border border-white/10 bg-[#121622]/90", className)}>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild disabled={!hasDetails}>
          <Button
            variant="ghost"
            className="h-auto w-full justify-between rounded-none bg-transparent px-3 py-2 font-normal hover:bg-white/[0.04]"
          >
            <div className="flex min-w-0 items-center gap-2">
              {getStateIcon()}
              <span className="truncate text-sm font-medium text-foreground">{toolPart.type}</span>
              {getStateBadge()}
            </div>
            {hasDetails && (
              <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-150", isOpen && "rotate-180")} />
            )}
          </Button>
        </CollapsibleTrigger>
        {hasDetails && (
          <CollapsibleContent className="border-t border-white/8">
            <div className="space-y-2.5 bg-black/25 p-3 text-xs">
              {input && Object.keys(input).length > 0 && (
                <div>
                  <h4 className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Paramètres</h4>
                  <div className="rounded-lg border border-white/8 bg-black/30 p-2 font-mono text-foreground/85">
                    {Object.entries(input).map(([key, value]) => (
                      <div key={key} className="mb-0.5 last:mb-0">
                        <span className="text-muted-foreground">{key}:</span> <span>{formatValue(value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {output && (
                <div>
                  <h4 className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Résultat</h4>
                  <div className="max-h-48 overflow-auto rounded-lg border border-white/8 bg-black/30 p-2 font-mono text-foreground/90">
                    <pre className="whitespace-pre-wrap">{formatValue(output)}</pre>
                  </div>
                </div>
              )}

              {state === "output-error" && toolPart.errorText && (
                <div className="rounded-lg border border-destructive/25 bg-destructive/10 p-2 text-destructive">{toolPart.errorText}</div>
              )}

              {toolCallId && (
                <div className="border-t border-white/8 pt-1.5 font-mono text-[11px] text-muted-foreground">ID : {toolCallId}</div>
              )}
            </div>
          </CollapsibleContent>
        )}
      </Collapsible>
    </div>
  );
};

export { Tool };
