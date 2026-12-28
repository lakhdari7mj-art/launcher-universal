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
    args: ["windows-mcp"],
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
