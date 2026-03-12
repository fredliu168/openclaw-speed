use serde::{Deserialize, Serialize};
use std::path::PathBuf;

pub mod commands;

/// Represents the installation status of a dependency.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DepStatus {
    pub name: String,
    pub installed: bool,
    pub version: Option<String>,
    pub path: Option<String>,
    pub required_version: Option<String>,
    pub meets_requirement: bool,
}

/// Combined environment check result.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvironmentStatus {
    pub node: DepStatus,
    pub npm: DepStatus,
    pub openclaw: DepStatus,
    pub config_dir: Option<String>,
    pub platform: String,
    pub arch: String,
}

/// Model provider info for the frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelProvider {
    pub id: String,
    pub name: String,
    pub env_key: String,
    pub base_url_key: Option<String>,
    pub api_key: Option<String>,
    pub base_url: Option<String>,
    pub is_custom: bool,
    pub configured: bool,
    pub models: Vec<ModelInfo>,
}

/// Individual model details.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub provider: String,
    pub description: Option<String>,
}

/// OpenClaw configuration structure (subset).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpenClawConfig {
    pub agent: Option<AgentConfig>,
    pub gateway: Option<GatewayConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentConfig {
    pub model: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GatewayConfig {
    pub port: Option<u16>,
    pub bind: Option<String>,
}

/// Gateway runtime status.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GatewayStatus {
    pub running: bool,
    pub pid: Option<u32>,
    pub port: Option<u16>,
    pub uptime_secs: Option<u64>,
}

/// Returns the OpenClaw config directory path.
pub fn get_openclaw_dir() -> Option<PathBuf> {
    dirs::home_dir().map(|h| h.join(".openclaw"))
}

/// Returns the OpenClaw config file path.
pub fn get_config_path() -> Option<PathBuf> {
    get_openclaw_dir().map(|d| d.join("openclaw.json"))
}

/// Returns the .env file path.
pub fn get_env_path() -> Option<PathBuf> {
    get_openclaw_dir().map(|d| d.join(".env"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            commands::check_environment,
            commands::read_config,
            commands::write_config,
            commands::read_env_file,
            commands::write_env_file,
            commands::check_gateway_status,
            commands::get_model_providers,
            commands::get_openclaw_home,
            commands::start_gateway,
            commands::stop_gateway,
            commands::generate_gateway_token,
            commands::test_model_connection,
            commands::read_gateway_logs,
            commands::tail_gateway_logs,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
