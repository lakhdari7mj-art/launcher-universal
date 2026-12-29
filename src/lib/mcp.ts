import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useState } from "react";

import { load, store } from "./storage";

export type McpServerConfig = {
  id: string;
  name: string;
  command: string;
  args: string[];
  enabled: boolean;
};

export type McpTool = {
  name: string;
  description: string;
  schema?: unknown;
};

export type McpProbeResult = {
  ok: boolean;
  tools: McpTool[];
  error?: string | null;
};

export type McpPreset = {
  name: string;
  description: string;
  command: string;
  args: string[];
};

export const MCP_PRESETS: readonly McpPreset[] = [
  {
    name: "Windows-MCP",
    description: "Contrôle UIA natif Windows (clics, fenêtres, navigateur)",
    command: "uvx",
    args: ["windows-mcp", "serve", "--transport", "stdio"],
  },
  {
    name: "DesktopCommanderMCP",
    description: "Terminal, fichiers locaux, recherche et processus",
    command: "npx",
    args: ["-y", "@wonderwhy-er/desktop-commander"],
  },
  {
    name: "Filesystem MCP",
    description: "Lecture et gestion encadrée de dossiers locaux",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "C:\\Users"],
  },
];

const STORAGE_KEY = "mcp-servers-preview";

export function useMcpServers() {
  const [servers, setServers] = useState<McpServerConfig[]>(() => (isTauri() ? [] : load<McpServerConfig[]>(STORAGE_KEY, [])));
  const [probes, setProbes] = useState<Record<string, McpProbeResult>>({});
  const [probing, setProbing] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isTauri()) return;
    void invoke<McpServerConfig[]>("get_mcp_servers").then(setServers, () => {});
  }, []);

  const persist = useCallback(async (next: McpServerConfig[]) => {
    setServers(next);
    if (isTauri()) {
      await invoke("save_mcp_servers", { servers: next });
    } else {
      store(STORAGE_KEY, next);
    }
  }, []);

  const addServer = useCallback(
    async (server: Omit<McpServerConfig, "id">) => {
      const created: McpServerConfig = { ...server, id: `mcp-${Date.now()}` };
      await persist([...servers, created]);
      return created;
    },
    [servers, persist],
  );

  const removeServer = useCallback(
    async (id: string) => {
      await persist(servers.filter((s) => s.id !== id));
    },
    [servers, persist],
  );

  const toggleServer = useCallback(
    async (id: string) => {
      await persist(servers.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
    },
    [servers, persist],
  );

  const probeServer = useCallback(async (config: McpServerConfig): Promise<McpProbeResult> => {
    setProbing((old) => ({ ...old, [config.id]: true }));
    try {
      const res: McpProbeResult = isTauri()
        ? await invoke<McpProbeResult>("probe_mcp_server", { config })
        : {
            ok: true,
            tools: [
              { name: "desktop_snapshot", description: "Capture l’arbre d’éléments Windows actif" },
              { name: "click_element", description: "Clique sur un contrôle Windows par nom" },
              { name: "read_file", description: "Lit un fichier local autorisé" },
            ],
          };
      setProbes((old) => ({ ...old, [config.id]: res }));
      return res;
    } catch (e) {
      const res: McpProbeResult = { ok: false, tools: [], error: String(e) };
      setProbes((old) => ({ ...old, [config.id]: res }));
      return res;
    } finally {
      setProbing((old) => ({ ...old, [config.id]: false }));
    }
  }, []);

  return { servers, probes, probing, addServer, removeServer, toggleServer, probeServer };
}

export type Extension = { id: string; name: string; tools: McpTool[] };
const KEPT_MS = 10 * 60_000;
let read: { key: string; at: number; list: Promise<Extension[]> } | null = null;
const activeServers = async () => (isTauri() ? (await invoke<McpServerConfig[]>("get_mcp_servers")).filter((s) => s.enabled) : []);

/** Les outils des serveurs activés. Chaque serveur est lancé pour répondre : la liste réussie est gardée dix minutes. */
export async function listExtensions(): Promise<Extension[]> {
  const servers = await activeServers();
  if (servers.length === 0) return [];
  const key = JSON.stringify(servers);
  if (read?.key !== key || Date.now() - read.at > KEPT_MS) {
    const promise = Promise.all(
      servers.map(async (config) => {
        const res = await invoke<McpProbeResult>("probe_mcp_server", { config }).catch(
          (): McpProbeResult => ({ ok: false, tools: [], error: "probe failed" }),
        );
        return { id: config.id, name: config.name, tools: res.ok ? res.tools : [] };
      }),
    );
    read = { key, at: Date.now(), list: promise };
    // Ne garde pas en cache un échec complet (ex. premier lancement lent ou serveur indisponible).
    void promise.then((items) => {
      if (items.every((item) => item.tools.length === 0) && read?.list === promise) read = null;
    });
  }
  return read.list;
}

export async function callExtension(id: string, tool: string, args: Record<string, unknown>): Promise<string> {
  const config = (await activeServers()).find((s) => s.id === id);
  if (!config) throw new Error("Ce serveur MCP n’est plus activé.");
  return invoke<string>("call_mcp_tool", { config, tool, arguments: args });
}
