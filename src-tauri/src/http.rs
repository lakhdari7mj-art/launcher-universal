use std::sync::Arc;
use std::time::Duration;

/// Utilise le chiffrement et les certificats de Windows.
pub fn agent(timeout: Duration) -> Result<ureq::Agent, String> {
    let tls = native_tls::TlsConnector::new().map_err(|e| e.to_string())?;
    Ok(ureq::AgentBuilder::new()
        .tls_connector(Arc::new(tls))
        .timeout_connect(Duration::from_secs(8))
        .timeout(timeout)
        .user_agent("DesktopLauncher/0.2")
        .build())
}
