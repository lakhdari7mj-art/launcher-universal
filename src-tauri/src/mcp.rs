//! Client MCP (Model Context Protocol) léger sur stdio (JSON-RPC 2.0) pour connecter
//! des serveurs externes (Windows-MCP, DesktopCommanderMCP, Filesystem, etc.) depuis Everdock.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::Duration;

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
    /// Les réglages attendus, tels que le serveur les décrit.
    #[serde(default)]
    pub schema: Value,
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
    let name = cfg.command.trim();
    // Windows ne trouve pas « npx » tout seul : c'est « npx.cmd ».
    start(name, &cfg.args).or_else(|e| if cfg!(windows) && e.kind() == std::io::ErrorKind::NotFound { start(&format!("{name}.cmd"), &cfg.args) } else { Err(e) }).map_err(|e| format!("Impossible de lancer « {name} » : {e}"))
}

fn start(name: &str, args: &[String]) -> std::io::Result<std::process::Child> {
    let mut cmd = Command::new(name);
    cmd.args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.spawn()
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

/// Le premier lancement peut télécharger le serveur.
const PATIENCE: Duration = Duration::from_secs(90);

/// Lance le serveur, se présente, envoie une demande, puis le referme. Un serveur muet est arrêté au bout de `PATIENCE`.
fn once(cfg: &McpServerConfig, method: &'static str, params: Value) -> Result<Value, String> {
    let mut child = spawn_mcp(cfg)?;
    let (answer, answered) = std::sync::mpsc::channel();
    let pipes = child.stdin.take().zip(child.stdout.take());
    std::thread::spawn(move || {
        let talk = || {
            let (mut stdin, stdout) = pipes.ok_or("Le serveur MCP n’est pas joignable.")?;
            let mut reader = BufReader::new(stdout);
            let hello = json!({ "protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": { "name": "Everdock", "version": env!("CARGO_PKG_VERSION") } });
            rpc(&mut stdin, &mut reader, 1, "initialize", hello)?;
            writeln!(stdin, "{}", json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })).map_err(|e| e.to_string())?;
            rpc(&mut stdin, &mut reader, 2, method, params)
        };
        let _ = answer.send(talk());
    });
    let result = answered.recv_timeout(PATIENCE).unwrap_or_else(|_| Err("Le serveur MCP ne répond pas.".into()));
    // Fermer le serveur libère aussi le fil qui l'attend.
    let _ = child.kill();
    let _ = child.wait();
    result
}

/// Teste un serveur MCP stdio (`initialize` puis `tools/list`).
pub fn probe(cfg: &McpServerConfig) -> McpProbeResult {
    match once(cfg, "tools/list", json!({})) {
        Ok(listed) => {
            let tool = |t: &Value| Some(McpTool { name: t["name"].as_str()?.into(), description: t["description"].as_str().unwrap_or_default().into(), schema: t["inputSchema"].clone() });
            McpProbeResult { ok: true, tools: listed["tools"].as_array().into_iter().flatten().filter_map(tool).collect(), error: None }
        }
        Err(error) => McpProbeResult { ok: false, tools: Vec::new(), error: Some(error) },
    }
}

/// Appelle un outil MCP précis sur un serveur configuré et renvoie le texte de sortie.
pub fn call_tool(cfg: &McpServerConfig, tool: &str, arguments: Value) -> Result<String, String> {
    let out = once(cfg, "tools/call", json!({ "name": tool, "arguments": arguments }))?;
    let texts: Vec<&str> = out["content"].as_array().into_iter().flatten().filter_map(|c| c["text"].as_str()).collect();
    let text = if texts.is_empty() { out.to_string() } else { texts.join("\n") };
    if out["isError"] == true { Err(text) } else { Ok(text) }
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

    #[cfg(unix)]
    #[test]
    fn talks_to_a_server_and_closes_it() {
        let script = r#"read a; echo '{"jsonrpc":"2.0","id":1,"result":{}}'; read b; read c; echo '{"jsonrpc":"2.0","id":2,"result":{"tools":[{"name":"lire","inputSchema":{"type":"object"}}],"content":[{"text":"refusé"}],"isError":true}}'; sleep 60"#;
        let cfg = McpServerConfig { id: "1".into(), name: "Faux".into(), command: "sh".into(), args: vec!["-c".into(), script.into()], enabled: true };
        let start = std::time::Instant::now();
        assert_eq!(probe(&cfg).tools, [McpTool { name: "lire".into(), description: String::new(), schema: json!({ "type": "object" }) }]);
        assert_eq!(call_tool(&cfg, "lire", json!({})), Err("refusé".into()));
        assert!(start.elapsed() < Duration::from_secs(20));
    }
}
