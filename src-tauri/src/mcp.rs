//! Client MCP (Model Context Protocol) léger sur stdio (JSON-RPC 2.0) pour connecter
//! des serveurs externes (Windows-MCP, DesktopCommanderMCP, Filesystem, etc.) depuis Everdock.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, Stdio};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct McpServerConfig {
    pub id: String,
    pub name: String,
    pub command: String,
    pub args: Vec<String>,
    pub enabled: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct McpTool {
    pub name: String,
    pub description: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct McpProbeResult {
    pub ok: bool,
    pub tools: Vec<McpTool>,
    pub error: Option<String>,
}

pub fn read_configs(file: &Path) -> Vec<McpServerConfig> {
    std::fs::read(file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub fn write_configs(file: &Path, servers: &[McpServerConfig]) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(servers).map_err(|e| e.to_string())?;
    crate::wishlist::replace(file, &bytes)
}

/// Seules des commandes exécutables propres (sans opérateurs shell) sont acceptées.
pub fn validate_config(cfg: &McpServerConfig) -> Result<(), String> {
    let cmd = cfg.command.trim();
    if cmd.is_empty() || cmd.len() > 160 {
        return Err("Commande MCP invalide.".into());
    }
    if cmd.chars().any(|c| matches!(c, '&' | '|' | ';' | '>' | '<' | '\n' | '\r')) {
        return Err("Caractère interdit dans la commande MCP.".into());
    }
    if cfg.args.len() > 24 || cfg.args.iter().any(|a| a.len() > 300 || a.contains('\n')) {
        return Err("Arguments MCP invalides.".into());
    }
    Ok(())
}

fn spawn_mcp(cfg: &McpServerConfig) -> Result<std::process::Child, String> {
    validate_config(cfg)?;
    let mut cmd = Command::new(cfg.command.trim());
    cmd.args(&cfg.args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.spawn().map_err(|e| format!("Impossible de lancer « {} » : {e}", cfg.command))
}

fn rpc(stdin: &mut impl Write, reader: &mut BufReader<impl std::io::Read>, id: u64, method: &str, params: Value) -> Result<Value, String> {
    let payload = json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params });
    writeln!(stdin, "{payload}").map_err(|e| e.to_string())?;
    stdin.flush().map_err(|e| e.to_string())?;
    for _ in 0..40 {
        let mut line = String::new();
        let n = reader.read_line(&mut line).map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("Le serveur MCP s’est fermé sans répondre.".into());
        }
        let Ok(val) = serde_json::from_str::<Value>(line.trim()) else { continue };
        if val.get("id").and_then(Value::as_u64) == Some(id) {
            if let Some(err) = val.get("error") {
                return Err(err["message"].as_str().unwrap_or("Erreur MCP").into());
            }
            return Ok(val.get("result").cloned().unwrap_or(Value::Null));
        }
    }
    Err("Délai dépassé en attendant la réponse MCP.".into())
}

/// Teste un serveur MCP stdio (`initialize` -> `tools/list`) puis le referme proprement.
pub fn probe(cfg: &McpServerConfig) -> McpProbeResult {
    let mut child = match spawn_mcp(cfg) {
        Ok(c) => c,
        Err(error) => return McpProbeResult { ok: false, tools: Vec::new(), error: Some(error) },
    };
    let result = (|| -> Result<Vec<McpTool>, String> {
        let mut stdin = child.stdin.take().ok_or("Entrée MCP indisponible.")?;
        let stdout = child.stdout.take().ok_or("Sortie MCP indisponible.")?;
        let mut reader = BufReader::new(stdout);
        let _ = rpc(
            &mut stdin,
            &mut reader,
            1,
            "initialize",
            json!({
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": { "name": "Everdock", "version": "0.22.1" }
            }),
        )?;
        let _ = writeln!(stdin, "{}", json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }));
        let _ = stdin.flush();
        let listed = rpc(&mut stdin, &mut reader, 2, "tools/list", json!({}))?;
        let tools = listed["tools"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|t| {
                let name = t["name"].as_str()?.to_string();
                let description = t["description"].as_str().unwrap_or_default().to_string();
                Some(McpTool { name, description })
            })
            .collect();
        Ok(tools)
    })();
    let _ = child.kill();
    let _ = child.wait();
    match result {
        Ok(tools) => McpProbeResult { ok: true, tools, error: None },
        Err(error) => McpProbeResult { ok: false, tools: Vec::new(), error: Some(error) },
    }
}

/// Appelle un outil MCP précis sur un serveur configuré et renvoie le texte de sortie.
pub fn call_tool(cfg: &McpServerConfig, tool: &str, arguments: Value) -> Result<String, String> {
    let mut child = spawn_mcp(cfg)?;
    let result = (|| -> Result<String, String> {
        let mut stdin = child.stdin.take().ok_or("Entrée MCP indisponible.")?;
        let stdout = child.stdout.take().ok_or("Sortie MCP indisponible.")?;
        let mut reader = BufReader::new(stdout);
        let _ = rpc(
            &mut stdin,
            &mut reader,
            1,
            "initialize",
            json!({
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": { "name": "Everdock", "version": "0.22.1" }
            }),
        )?;
        let _ = writeln!(stdin, "{}", json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }));
        let _ = stdin.flush();
        let out = rpc(&mut stdin, &mut reader, 2, "tools/call", json!({ "name": tool, "arguments": arguments }))?;
        let texts: Vec<String> = out["content"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|c| c["text"].as_str().map(str::to_string))
            .collect();
        if texts.is_empty() {
            Ok(out.to_string())
        } else {
            Ok(texts.join("\n"))
        }
    })();
    let _ = child.kill();
    let _ = child.wait();
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_shell_injection_in_mcp_commands() {
        let ok = McpServerConfig { id: "1".into(), name: "Win".into(), command: "uvx".into(), args: vec!["windows-mcp".into()], enabled: true };
        assert!(validate_config(&ok).is_ok());

        let bad = McpServerConfig { id: "2".into(), name: "Bad".into(), command: "uvx && calc".into(), args: vec![], enabled: true };
        assert!(validate_config(&bad).is_err());
    }
}
