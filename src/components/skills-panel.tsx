import {
  AppWindow,
  CheckCircle2,
  Cpu,
  FileSearch,
  Gamepad2,
  Loader2,
  Play,
  Plug,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { SwitchMark } from "@/components/ui/switch-mark";
import { MCP_PRESETS, useMcpServers } from "@/lib/mcp";
import { useSkills, type SkillPackId } from "@/lib/skills";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const PACK_ICONS: Record<SkillPackId, LucideIcon> = {
  windows: AppWindow,
  files: FileSearch,
  system: Cpu,
  media: Volume2,
  productivity: SlidersHorizontal,
  gaming: Gamepad2,
};

type SkillsPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRunExample: (prompt: string) => void;
};

/**
 * Catalogue & gestionnaire des packs de skills PC natifs + connecteur de serveurs MCP externes.
 */
export function SkillsPanel({ open, onOpenChange, onRunExample }: SkillsPanelProps) {
  const [view, setView] = useState<"native" | "mcp">("native");
  const { packs, enabledCount, totalCount, isEnabled, toggle } = useSkills();
  const mcp = useMcpServers();

  const [name, setName] = useState("");
  const [command, setCommand] = useState("");
  const [args, setArgs] = useState("");

  const testExample = (packId: SkillPackId, example: string) => {
    if (!isEnabled(packId)) toggle(packId);
    onOpenChange(false);
    onRunExample(example);
  };

  const addCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !command.trim()) return;
    try {
      const created = await mcp.addServer({
        name: name.trim(),
        command: command.trim(),
        args: args.trim() ? args.trim().split(/\s+/) : [],
        enabled: true,
      });
      setName("");
      setCommand("");
      setArgs("");
      toast(`Serveur MCP « ${created.name} » ajouté`, { tone: "success" });
    } catch (err) {
      toast(String(err), { tone: "error" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(740px,calc(100vh-4rem))] max-w-[min(820px,calc(100%-2rem))] flex-col gap-4 overflow-hidden border-white/14 bg-[#10141f] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pr-10">
          <div>
            <DialogTitle className="flex items-center gap-2.5 text-xl">
              <span className="grid size-8 place-items-center rounded-xl bg-[rgb(144_156_255/0.16)] text-[#cbd1ff] ring-1 ring-inset ring-[rgb(144_156_255/0.3)]">
                <Sparkles className="size-4.5" />
              </span>
              Skills & Tools PC
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm">
              {enabledCount}/{totalCount} packs natifs actifs · {mcp.servers.length} serveur{mcp.servers.length > 1 ? "s" : ""} MCP · Voix <kbd className="kbd">Alt V</kbd> ou <kbd className="kbd">Alt Espace</kbd> partout sur Windows.
            </DialogDescription>
          </div>
          <Segmented
            label="Type de skills"
            value={view}
            onChange={setView}
            options={[
              ["native", `Skills natifs (${enabledCount}/${totalCount})`],
              ["mcp", `Serveurs MCP (${mcp.servers.length})`],
            ]}
          />
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-[rgb(76_214_174/0.09)] px-3.5 py-2 text-xs text-[#9ef5db] ring-1 ring-inset ring-[rgb(76_214_174/0.24)]">
          <ShieldCheck aria-hidden className="size-4 shrink-0 text-[#5ce0b8]" />
          <span>Liste blanche stricte · Confirmations humaines actives · Jamais déclenchable depuis le contenu d’un mail.</span>
        </div>

        {view === "native" ? (
          <div className="scroll-area -mx-1 grid flex-1 gap-3 px-1 pb-2 sm:grid-cols-2">
            {packs.map((pack) => {
              const on = isEnabled(pack.id);
              const Icon = PACK_ICONS[pack.id];
              return (
                <section
                  key={pack.id}
                  className={cn("flex flex-col gap-3 rounded-2xl border p-4 transition-opacity duration-150", !on && "opacity-65")}
                  style={{
                    borderColor: on ? `rgb(${pack.rgb} / 0.3)` : "rgb(255 255 255 / 0.08)",
                    backgroundColor: "#131722",
                    backgroundImage: on ? `radial-gradient(95% 110% at 0% 0%, rgb(${pack.rgb} / 0.14), transparent 65%)` : undefined,
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="grid size-9 shrink-0 place-items-center rounded-xl"
                        style={{
                          color: pack.tint,
                          backgroundColor: `rgb(${pack.rgb} / 0.15)`,
                          boxShadow: `inset 0 0 0 1px rgb(${pack.rgb} / 0.28)`,
                        }}
                      >
                        <Icon className="size-4.5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-foreground">{pack.title}</h3>
                        <p className="text-[11px] text-muted-foreground">{pack.tools.length} skills inclus</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={`${on ? "Désactiver" : "Activer"} ${pack.title}`}
                      onClick={() => {
                        toggle(pack.id);
                        toast(on ? `Pack « ${pack.title} » désactivé` : `Pack « ${pack.title} » activé`, {
                          tone: on ? "warning" : "success",
                          duration: 2000,
                        });
                      }}
                      className="cursor-pointer rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      style={{ "--accent-color": pack.tint, "--accent-rgb": pack.rgb } as React.CSSProperties}
                    >
                      <SwitchMark on={on} />
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">{pack.description}</p>

                  <ul className="mt-auto flex flex-col gap-1.5 pt-1">
                    {pack.tools.map((tool) => (
                      <li
                        key={tool.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-2.5 py-1.5 ring-1 ring-inset ring-white/7"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground">
                            <span className="truncate">{tool.label}</span>
                            {tool.requiresConfirmation && (
                              <span className="shrink-0 rounded-full bg-[rgb(245_190_88/0.16)] px-1.5 py-0.5 text-[10px] text-[#fde4ab]">
                                Confirm.
                              </span>
                            )}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">« {tool.example} »</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => testExample(pack.id, tool.example)}
                          className="h-7 shrink-0 gap-1 rounded-lg px-2 text-[11px] text-foreground/85 hover:bg-white/10"
                        >
                          <Play className="size-3! fill-current" />
                          Tester
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="scroll-area -mx-1 flex flex-1 flex-col gap-4 px-1 pb-2">
            {/* Préréglages MCP populaires */}
            <section>
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Ajouter un serveur populaire (stdio MCP)</h3>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {MCP_PRESETS.map((preset) => {
                  const already = mcp.servers.some((s) => s.name === preset.name);
                  return (
                    <div key={preset.name} className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#131722] p-3.5">
                      <div>
                        <p className="text-sm font-semibold text-foreground">{preset.name}</p>
                        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{preset.description}</p>
                        <code className="mt-2 block truncate rounded-md bg-black/35 px-2 py-1 font-mono text-[11px] text-[#cbd1ff]">
                          {preset.command} {preset.args.join(" ")}
                        </code>
                      </div>
                      <Button
                        type="button"
                        variant={already ? "ghost" : "secondary"}
                        size="sm"
                        disabled={already}
                        onClick={() =>
                          void mcp
                            .addServer({ name: preset.name, command: preset.command, args: [...preset.args], enabled: true })
                            .then(() => toast(`${preset.name} ajouté`, { tone: "success" }))
                        }
                        className="h-8 w-full rounded-xl text-xs"
                      >
                        <Plus className="size-3.5!" />
                        {already ? "Déjà ajouté" : "Ajouter"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Serveurs configurés */}
            {mcp.servers.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Serveurs configurés</h3>
                {mcp.servers.map((server) => {
                  const probe = mcp.probes[server.id];
                  const busy = mcp.probing[server.id];
                  return (
                    <div key={server.id} className="rounded-2xl border border-white/10 bg-[#131722] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="grid size-8.5 place-items-center rounded-xl bg-[rgb(144_156_255/0.16)] text-[#cbd1ff]">
                            <Plug className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">{server.name}</p>
                            <p className="truncate font-mono text-[11px] text-muted-foreground">
                              {server.command} {server.args.join(" ")}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() => void mcp.probeServer(server)}
                            className="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
                          >
                            {busy ? <Loader2 className="size-3.5! animate-spin" /> : <RefreshCw className="size-3.5!" />}
                            Tester
                          </Button>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={server.enabled}
                            aria-label={`Activer ${server.name}`}
                            onClick={() => void mcp.toggleServer(server.id)}
                            className="cursor-pointer rounded-full p-1"
                          >
                            <SwitchMark on={server.enabled} />
                          </button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Supprimer ${server.name}`}
                            onClick={() => void mcp.removeServer(server.id)}
                            className="size-8 rounded-lg hover:text-destructive"
                          >
                            <Trash2 className="size-3.5!" />
                          </Button>
                        </div>
                      </div>

                      {probe && (
                        <div className="mt-2.5 rounded-xl bg-black/28 p-2.5 text-xs ring-1 ring-inset ring-white/7">
                          {probe.ok ? (
                            <>
                              <p className="flex items-center gap-1.5 font-medium text-[#8ef0d2]">
                                <CheckCircle2 className="size-3.5" />
                                Connecté · {probe.tools.length} outil{probe.tools.length > 1 ? "s" : ""} découvert{probe.tools.length > 1 ? "s" : ""}
                              </p>
                              {probe.tools.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {probe.tools.slice(0, 8).map((t) => (
                                    <span key={t.name} title={t.description} className="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-foreground/85">
                                      {t.name}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </>
                          ) : (
                            <p className="flex items-center gap-1.5 text-[#ffb4c2]">
                              <XCircle className="size-3.5 shrink-0" />
                              {probe.error ?? "Connexion impossible"}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {/* Ajout personnalisé */}
            <form onSubmit={(e) => void addCustom(e)} className="rounded-2xl border border-white/10 bg-[#131722] p-4">
              <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Serveur MCP personnalisé</h3>
              <div className="grid gap-2 sm:grid-cols-3">
                <Input placeholder="Nom (ex. Notion)" value={name} onChange={(e) => setName(e.target.value)} className="h-9.5 text-sm" />
                <Input placeholder="Commande (ex. npx)" value={command} onChange={(e) => setCommand(e.target.value)} className="h-9.5 text-sm" />
                <Input placeholder="Arguments (ex. -y ...)" value={args} onChange={(e) => setArgs(e.target.value)} className="h-9.5 text-sm" />
              </div>
              <Button type="submit" size="sm" disabled={!name.trim() || !command.trim()} className="mt-3 h-8.5 rounded-xl text-xs">
                <Plus className="size-3.5!" /> Ajouter le serveur
              </Button>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
