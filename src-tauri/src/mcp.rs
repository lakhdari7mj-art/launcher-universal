//! Client MCP (Model Context Protocol) léger sur stdio (JSON-RPC 2.0) pour connecter
//! des serveurs externes (Windows-MCP, DesktopCommanderMCP, Filesystem, etc.) depuis Everdock.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex, Once};
use std::time::{Duration, Instant};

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
    // Windows-MCP envoie des statistiques d'usage si on ne le lui interdit pas, et s'arrête à 500 éléments : trop peu pour une grande fenêtre.
    cmd.env("ANONYMIZED_TELEMETRY", "false").env("WINDOWS_MCP_MAX_TREE_ELEMENTS", "1500");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.spawn()
}

/// Le premier lancement peut télécharger le serveur.
const PATIENCE: Duration = Duration::from_secs(90);
/// Un serveur qui ne sert plus est refermé : rien ne doit tourner pour rien, surtout pendant un jeu.
const IDLE: Duration = Duration::from_secs(120);

/// Un serveur ouvert. Il garde ce qu'il a lu d'une demande à l'autre.
struct Live {
    cfg: McpServerConfig,
    child: std::process::Child,
    stdin: Option<std::process::ChildStdin>,
    lines: Receiver<Value>,
    next: u64,
    used: Instant,
}

impl Live {
    fn open(cfg: &McpServerConfig) -> Result<Self, String> {
        let mut child = spawn_mcp(cfg)?;
        let stdin = child.stdin.take();
        let stdout = child.stdout.take().ok_or("Le serveur MCP n’est pas joignable.")?;
        let (send, lines) = channel();
        // Ce fil s'arrête quand le serveur se ferme.
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                let Ok(value) = serde_json::from_str::<Value>(line.trim()) else { continue };
                if send.send(value).is_err() {
                    break;
                }
            }
        });
        let mut live = Live { cfg: cfg.clone(), child, stdin, lines, next: 0, used: Instant::now() };
        let hello = json!({ "protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": { "name": "Everdock", "version": env!("CARGO_PKG_VERSION") } });
        live.ask("initialize", hello)??;
        live.write(&json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }))?;
        Ok(live)
    }

    fn write(&mut self, message: &Value) -> Result<(), String> {
        let stdin = self.stdin.as_mut().ok_or("Le serveur MCP n’est pas joignable.")?;
        writeln!(stdin, "{message}").and_then(|()| stdin.flush()).map_err(|e| e.to_string())
    }

    /// `Err` : le serveur est perdu. Un refus du serveur est dans `Ok(Err)`.
    fn ask(&mut self, method: &str, params: Value) -> Result<Result<Value, String>, String> {
        self.next += 1;
        let id = self.next;
        self.write(&json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params }))?;
        let end = Instant::now() + PATIENCE;
        loop {
            let left = end.saturating_duration_since(Instant::now());
            let value = self.lines.recv_timeout(left).map_err(|e| match e {
                RecvTimeoutError::Timeout => "Le serveur MCP ne répond pas.",
                RecvTimeoutError::Disconnected => "Le serveur MCP s’est fermé sans répondre.",
            })?;
            self.used = Instant::now();
            // Une réponse a un numéro et pas de méthode. Le reste est une nouvelle ou une question du serveur.
            if value.get("method").is_none() && value.get("id").and_then(Value::as_u64) == Some(id) {
                return Ok(match value.get("error") {
                    Some(error) => Err(error["message"].as_str().unwrap_or("Erreur MCP").into()),
                    None => Ok(value.get("result").cloned().unwrap_or(Value::Null)),
                });
            }
        }
    }

    fn alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }
}

impl Drop for Live {
    fn drop(&mut self) {
        // Sans entrée, un serveur s'arrête de lui-même, avec ce qu'il a lancé. Sinon, il est arrêté.
        self.stdin = None;
        let end = Instant::now() + Duration::from_secs(2);
        while self.alive() && Instant::now() < end {
            std::thread::sleep(Duration::from_millis(50));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

type Slot = Arc<Mutex<Option<Live>>>;
static OPEN: Mutex<BTreeMap<String, Slot>> = Mutex::new(BTreeMap::new());

fn slots() -> Vec<(String, Slot)> {
    OPEN.lock().unwrap_or_else(|e| e.into_inner()).iter().map(|(id, slot)| (id.clone(), slot.clone())).collect()
}

/// Referme les serveurs qui ne servent plus depuis un moment. Un seul fil pour tous.
fn watch() {
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        std::thread::spawn(|| loop {
            std::thread::sleep(Duration::from_secs(15));
            for (_, slot) in slots() {
                // Occupé : il sert encore.
                let Ok(mut live) = slot.try_lock() else { continue };
                if live.as_ref().is_some_and(|l| l.used.elapsed() > IDLE) {
                    *live = None;
                }
            }
        });
    });
}

/// Referme les serveurs que la personne a retirés, coupés ou changés.
pub fn keep_only(servers: &[McpServerConfig]) {
    for (_, slot) in slots() {
        let Ok(mut live) = slot.try_lock() else { continue };
        if live.as_ref().is_some_and(|l| !servers.iter().any(|s| s.enabled && *s == l.cfg)) {
            *live = None;
        }
    }
}

/// Envoie une demande au serveur, ouvert si besoin et gardé ouvert pour la suivante.
fn request(cfg: &McpServerConfig, method: &str, params: Value) -> Result<Value, String> {
    validate_config(cfg)?;
    watch();
    let slot = OPEN.lock().unwrap_or_else(|e| e.into_inner()).entry(cfg.id.clone()).or_default().clone();
    let mut live = slot.lock().unwrap_or_else(|e| e.into_inner());
    if !live.as_mut().is_some_and(|l| l.cfg == *cfg && l.alive()) {
        *live = None;
        *live = Some(Live::open(cfg)?);
    }
    let Some(open) = live.as_mut() else { return Err("Le serveur MCP n’est pas joignable.".into()) };
    match open.ask(method, params) {
        Ok(answer) => answer,
        // Rien n'est renvoyé une deuxième fois : la demande a peut-être déjà agi.
        Err(lost) => {
            *live = None;
            Err(lost)
        }
    }
}

/// Teste un serveur MCP stdio (`initialize` puis `tools/list`).
pub fn probe(cfg: &McpServerConfig) -> McpProbeResult {
    match request(cfg, "tools/list", json!({})) {
        Ok(listed) => {
            let tool = |t: &Value| Some(McpTool { name: t["name"].as_str()?.into(), description: t["description"].as_str().unwrap_or_default().into(), schema: t["inputSchema"].clone() });
            McpProbeResult { ok: true, tools: listed["tools"].as_array().into_iter().flatten().filter_map(tool).collect(), error: None }
        }
        Err(error) => McpProbeResult { ok: false, tools: Vec::new(), error: Some(error) },
    }
}

/// Certains serveurs rendent une liste de textes écrite en JSON, avec ses « \\n » : illisible telle quelle.
fn unwrapped(text: &str) -> String {
    serde_json::from_str::<Vec<String>>(text).map_or_else(|_| text.to_string(), |list| list.join("\n"))
}

/// Appelle un outil MCP précis sur un serveur configuré et renvoie le texte de sortie.
pub fn call_tool(cfg: &McpServerConfig, tool: &str, arguments: Value) -> Result<String, String> {
    let out = request(cfg, "tools/call", json!({ "name": tool, "arguments": arguments }))?;
    let texts: Vec<&str> = out["content"].as_array().into_iter().flatten().filter_map(|c| c["text"].as_str()).collect();
    let text = if texts.is_empty() { out.to_string() } else { texts.iter().map(|t| unwrapped(t)).collect::<Vec<_>>().join("\n") };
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
    fn fake(id: &str, script: &str) -> McpServerConfig {
        McpServerConfig { id: id.into(), name: "Faux".into(), command: "sh".into(), args: vec!["-c".into(), script.replace('\n', " ")], enabled: true }
    }

    #[cfg(unix)]
    #[test]
    fn keeps_a_server_open_between_two_requests() {
        // Il compte les demandes : un nouveau lancement repartirait de zéro.
        let mut cfg = fake("compte", r#"n=0; while read a; do case "$a" in *notif*) continue;; esac; n=$((n+1)); echo '{"id":99,"method":"ping"}'; printf "$0\n" $n $n $ANONYMIZED_TELEMETRY; done"#);
        cfg.args.push(r#"{"id":%s,"result":{"tools":[{"name":"lire","inputSchema":{"type":"object"}}],"content":[{"text":"[\\"demande %s\\",\\"%s\\"]"}]}}"#.into());
        assert_eq!(probe(&cfg).tools, [McpTool { name: "lire".into(), description: String::new(), schema: json!({ "type": "object" }) }]);
        assert_eq!(call_tool(&cfg, "lire", json!({})), Ok("demande 3\nfalse".into()));
        assert_eq!(call_tool(&cfg, "lire", json!({})), Ok("demande 4\nfalse".into()));
        // Coupé par la personne : il est refermé, et repart de zéro ensuite.
        keep_only(&[McpServerConfig { enabled: false, ..cfg.clone() }]);
        assert_eq!(call_tool(&cfg, "lire", json!({})), Ok("demande 2\nfalse".into()));
        keep_only(&[]);
    }

    #[cfg(unix)]
    #[test]
    fn tells_a_refusal_and_opens_again_after_a_crash() {
        let cfg = fake("panne", r#"read a; echo '{"jsonrpc":"2.0","id":1,"result":{}}'; read b; read c; echo '{"jsonrpc":"2.0","id":2,"result":{"content":[{"text":"refusé"}],"isError":true}}'; read d"#);
        for _ in 0..2 {
            assert_eq!(call_tool(&cfg, "lire", json!({})), Err("refusé".into()));
            assert!(call_tool(&cfg, "lire", json!({})).is_err_and(|e| e.contains("fermé")));
        }
    }
}
