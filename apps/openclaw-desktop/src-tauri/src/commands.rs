use crate::{
    get_config_path, get_env_path, get_openclaw_dir, DepStatus, EnvironmentStatus, GatewayStatus,
    ModelProvider, ModelInfo,
};
use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::process::Command;

/// Check if a command is available and get its version.
fn check_command(cmd: &str, version_flag: &str) -> DepStatus {
    let path = which::which(cmd).ok();
    let (installed, version) = if path.is_some() {
        let output = Command::new(cmd).arg(version_flag).output();
        match output {
            Ok(o) => {
                let ver = String::from_utf8_lossy(&o.stdout).trim().to_string();
                (true, Some(ver))
            }
            Err(_) => (true, None),
        }
    } else {
        (false, None)
    };

    DepStatus {
        name: cmd.to_string(),
        installed,
        version,
        path: path.map(|p| p.to_string_lossy().to_string()),
        required_version: None,
        meets_requirement: installed,
    }
}

/// Compare semver: return true if `version` >= `required`.
fn version_gte(version: &str, required: &str) -> bool {
    // Extract numeric parts from version strings like "v22.16.0" or "10.8.1"
    let parse = |s: &str| -> Vec<u64> {
        s.trim_start_matches('v')
            .split('.')
            .filter_map(|p| p.parse::<u64>().ok())
            .collect()
    };
    let v = parse(version);
    let r = parse(required);
    for i in 0..r.len().max(v.len()) {
        let vi = v.get(i).copied().unwrap_or(0);
        let ri = r.get(i).copied().unwrap_or(0);
        if vi > ri {
            return true;
        }
        if vi < ri {
            return false;
        }
    }
    true
}

/// Tauri command: check the system environment for all dependencies.
#[tauri::command]
pub fn check_environment() -> EnvironmentStatus {
    // Node.js check
    let mut node = check_command("node", "--version");
    node.name = "Node.js".to_string();
    node.required_version = Some("22.12.0".to_string());
    if let Some(ref ver) = node.version {
        node.meets_requirement = version_gte(ver, "22.12.0");
    } else {
        node.meets_requirement = false;
    }

    // npm check
    let mut npm = check_command("npm", "--version");
    npm.name = "npm".to_string();

    // OpenClaw CLI check
    let mut openclaw = check_command("openclaw", "--version");
    openclaw.name = "OpenClaw CLI".to_string();

    // Config dir
    let config_dir = get_openclaw_dir().map(|d| d.to_string_lossy().to_string());

    EnvironmentStatus {
        node,
        npm,
        openclaw,
        config_dir,
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

/// Tauri command: read the current OpenClaw configuration.
#[tauri::command]
pub fn read_config() -> Result<String, String> {
    let path = get_config_path().ok_or("Cannot determine config path")?;
    if !path.exists() {
        return Ok("{}".to_string());
    }
    fs::read_to_string(&path).map_err(|e| format!("Failed to read config: {}", e))
}

/// Tauri command: write configuration to openclaw.json.
#[tauri::command]
pub fn write_config(content: String) -> Result<(), String> {
    let path = get_config_path().ok_or("Cannot determine config path")?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create config dir: {}", e))?;
    }
    fs::write(&path, &content).map_err(|e| format!("Failed to write config: {}", e))
}

/// Tauri command: read .env file.
#[tauri::command]
pub fn read_env_file() -> Result<String, String> {
    let path = get_env_path().ok_or("Cannot determine .env path")?;
    if !path.exists() {
        return Ok(String::new());
    }
    fs::read_to_string(&path).map_err(|e| format!("Failed to read .env: {}", e))
}

/// Tauri command: write to .env file.
#[tauri::command]
pub fn write_env_file(content: String) -> Result<(), String> {
    let path = get_env_path().ok_or("Cannot determine .env path")?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create dir: {}", e))?;
    }
    fs::write(&path, &content).map_err(|e| format!("Failed to write .env: {}", e))?;

    // Set file permissions to 600 on Unix
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let perms = std::fs::Permissions::from_mode(0o600);
        fs::set_permissions(&path, perms)
            .map_err(|e| format!("Failed to set permissions: {}", e))?;
    }

    Ok(())
}

/// Tauri command: check gateway status.
#[tauri::command]
pub fn check_gateway_status() -> GatewayStatus {
    // Check if gateway is running by trying http healthcheck
    let output = Command::new("curl")
        .args(["-s", "-o", "/dev/null", "-w", "%{http_code}", "http://127.0.0.1:18789/healthz"])
        .output();

    let running = match output {
        Ok(o) => {
            let code = String::from_utf8_lossy(&o.stdout).trim().to_string();
            code == "200"
        }
        Err(_) => false,
    };

    GatewayStatus {
        running,
        pid: None,
        port: if running { Some(18789) } else { None },
        uptime_secs: None,
    }
}

/// Tauri command: get the list of supported model providers.
#[tauri::command]
pub fn get_model_providers() -> Vec<ModelProvider> {
    let env_content = get_env_path()
        .and_then(|p| fs::read_to_string(p).ok())
        .unwrap_or_default();

    let has_env_key = |key: &str| -> bool {
        env_content.lines().any(|line| {
            let trimmed = line.trim();
            !trimmed.starts_with('#') && trimmed.starts_with(key) && trimmed.contains('=')
        })
    };

    let get_env_val = |key: &str| -> Option<String> {
        env_content.lines().find_map(|line| {
            let trimmed = line.trim();
            if !trimmed.starts_with('#') && trimmed.starts_with(key) && trimmed.contains('=') {
                Some(trimmed.splitn(2, '=').nth(1)?.to_string())
            } else {
                None
            }
        })
    };

    let config_path = crate::get_config_path();
    let config_json: serde_json::Value = config_path
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(serde_json::Value::Null);

    let mut providers: Vec<ModelProvider> = Vec::new();

    // Standard hardcoded providers
    let standard_ids = vec!["openai", "anthropic", "google", "openrouter"];
    
    // Setup initial static list (with env key checks)
    let mut known_providers = vec![
        ModelProvider {
            id: "openai".into(),
            name: "OpenAI".into(),
            env_key: "OPENAI_API_KEY".into(),
            base_url_key: None,
            api_key: get_env_val("OPENAI_API_KEY"),
            base_url: None,
            is_custom: false,
            configured: has_env_key("OPENAI_API_KEY"),
            models: vec![
                ModelInfo { id: "openai/gpt-5.2".into(), name: "GPT-5.2".into(), provider: "openai".into(), description: Some("最新旗舰模型，通用性最佳".into()) },
                ModelInfo { id: "openai/gpt-4.1".into(), name: "GPT-4.1".into(), provider: "openai".into(), description: Some("高性能通用模型".into()) },
                ModelInfo { id: "openai/gpt-4.1-mini".into(), name: "GPT-4.1 Mini".into(), provider: "openai".into(), description: Some("轻量级，速度更快".into()) },
                ModelInfo { id: "openai/codex-3".into(), name: "Codex-3".into(), provider: "openai".into(), description: Some("代码开发专用模型".into()) },
            ],
        },
        ModelProvider {
            id: "anthropic".into(),
            name: "Anthropic".into(),
            env_key: "ANTHROPIC_API_KEY".into(),
            base_url_key: None,
            api_key: get_env_val("ANTHROPIC_API_KEY"),
            base_url: None,
            is_custom: false,
            configured: has_env_key("ANTHROPIC_API_KEY"),
            models: vec![
                ModelInfo { id: "anthropic/claude-opus-4-6".into(), name: "Claude Opus 4.6".into(), provider: "anthropic".into(), description: Some("推荐：最强综合能力".into()) },
                ModelInfo { id: "anthropic/claude-sonnet-4".into(), name: "Claude Sonnet 4".into(), provider: "anthropic".into(), description: Some("平衡性能与速度".into()) },
                ModelInfo { id: "anthropic/claude-haiku-3.5".into(), name: "Claude Haiku 3.5".into(), provider: "anthropic".into(), description: Some("最快响应速度".into()) },
            ],
        },
        ModelProvider {
            id: "google".into(),
            name: "Google Gemini".into(),
            env_key: "GEMINI_API_KEY".into(),
            base_url_key: None,
            api_key: get_env_val("GEMINI_API_KEY"),
            base_url: None,
            is_custom: false,
            configured: has_env_key("GEMINI_API_KEY"),
            models: vec![
                ModelInfo { id: "google/gemini-3.0-pro".into(), name: "Gemini 3.0 Pro".into(), provider: "google".into(), description: Some("推荐：性价比最优".into()) },
                ModelInfo { id: "google/gemini-2.5-flash".into(), name: "Gemini 2.5 Flash".into(), provider: "google".into(), description: Some("超快推理速度".into()) },
            ],
        },
        ModelProvider {
            id: "openrouter".into(),
            name: "OpenRouter".into(),
            env_key: "OPENROUTER_API_KEY".into(),
            base_url_key: None,
            api_key: get_env_val("OPENROUTER_API_KEY"),
            base_url: None,
            is_custom: false,
            configured: has_env_key("OPENROUTER_API_KEY"),
            models: vec![
                ModelInfo { id: "openrouter/auto".into(), name: "Auto (智能路由)".into(), provider: "openrouter".into(), description: Some("自动选择最佳模型".into()) },
            ],
        },
    ];

    // Check for "custom" in .env
    let mut custom_configured = has_env_key("CUSTOM_OPENAI_API_KEY") && has_env_key("CUSTOM_OPENAI_BASE_URL");
    let mut custom_base_url = get_env_val("CUSTOM_OPENAI_BASE_URL");
    let mut custom_api_key = get_env_val("CUSTOM_OPENAI_API_KEY");

    let mut custom_models = Vec::new();

    // Add dynamic providers from openclaw.json
    if let Some(config_providers) = config_json.get("models").and_then(|m| m.get("providers")).and_then(|p| p.as_object()) {
        for (id, data) in config_providers {
            if standard_ids.contains(&id.as_str()) {
                // Update standard provider if found in config
                if let Some(p) = known_providers.iter_mut().find(|p| &p.id == id) {
                    if let Some(ak) = data.get("apiKey").and_then(|v| v.as_str()) {
                        p.api_key = Some(ak.to_string());
                        p.configured = true;
                    }
                    if let Some(bu) = data.get("baseUrl").and_then(|v| v.as_str()) {
                        p.base_url = Some(bu.to_string());
                    }
                }
                continue;
            }

            let mut models = Vec::new();
            if let Some(config_models) = data.get("models").and_then(|m| m.as_array()) {
                for m in config_models {
                    if let (Some(mid), Some(mname)) = (m.get("id").and_then(|v| v.as_str()), m.get("name").and_then(|v| v.as_str())) {
                        models.push(ModelInfo {
                            id: format!("{}/{}", id, mid),
                            name: mname.to_string(),
                            provider: id.clone(),
                            description: m.get("description").and_then(|v| v.as_str()).map(|s| s.to_string()),
                        });
                    }
                }
            }

            if id == "custom" {
                if let Some(ak) = data.get("apiKey").and_then(|v| v.as_str()) {
                    custom_api_key = Some(ak.to_string());
                }
                if let Some(bu) = data.get("baseUrl").and_then(|v| v.as_str()) {
                    custom_base_url = Some(bu.to_string());
                }
                custom_configured = custom_api_key.is_some() && custom_base_url.is_some();
                if !models.is_empty() {
                    custom_models = models;
                }
                continue;
            }

            // Other dynamic providers (treat as OpenAI Compatible)
            let name = data.get("name").and_then(|v| v.as_str()).unwrap_or(id);
            let api_key = data.get("apiKey").and_then(|v| v.as_str()).map(|s| s.to_string());
            let base_url = data.get("baseUrl").and_then(|v| v.as_str()).map(|s| s.to_string());
            
            if models.is_empty() {
                models.push(ModelInfo {
                    id: format!("{}/default", id),
                    name: "Default Model".into(),
                    provider: id.clone(),
                    description: Some("默认模型".into()),
                });
            }

            providers.push(ModelProvider {
                id: id.clone(),
                name: name.to_string(),
                env_key: "".into(), // Direct config providers don't use env keys by default
                base_url_key: None,
                api_key,
                base_url,
                is_custom: true,
                configured: true,
                models,
            });
        }
    }

    if custom_models.is_empty() {
        custom_models.push(ModelInfo { 
            id: "custom/your-model-name".into(), 
            name: "Custom Model".into(), 
            provider: "custom".into(), 
            description: Some("自定义模型名称".into()) 
        });
    }

    // Add the default "custom" template
    providers.push(ModelProvider {
        id: "custom".into(),
        name: "OpenAI Compatible".into(),
        env_key: "CUSTOM_OPENAI_API_KEY".into(),
        base_url_key: Some("CUSTOM_OPENAI_BASE_URL".into()),
        api_key: custom_api_key,
        base_url: custom_base_url,
        is_custom: true,
        configured: custom_configured,
        models: custom_models,
    });

    // Combine standard and dynamic providers
    let mut final_list = known_providers;
    final_list.extend(providers);
    final_list
}

/// Tauri command: test the connection to a specific model.
/// We use reqwest to do a simple chat completion with "Hi" to see if it is configured correctly.
#[tauri::command]
pub async fn test_model_connection(
    provider_id: String, 
    model: String,
    api_key_override: Option<String>,
    base_url_override: Option<String>
) -> Result<bool, String> {
    let env_content = get_env_path()
        .and_then(|p| fs::read_to_string(p).ok())
        .unwrap_or_default();

    let get_env_val = |key: &str| -> Option<String> {
        env_content.lines().find_map(|line| {
            let trimmed = line.trim();
            if !trimmed.starts_with('#') && trimmed.starts_with(key) && trimmed.contains('=') {
                Some(trimmed.splitn(2, '=').nth(1)?.to_string())
            } else {
                None
            }
        })
    };

    let config_path = crate::get_config_path();
    let config_json: serde_json::Value = config_path
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(serde_json::Value::Null);

    let get_config_provider = |id: &str| -> Option<&serde_json::Map<String, serde_json::Value>> {
        config_json.get("models")?.get("providers")?.get(id)?.as_object()
    };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {}", e))?;
    
    // Determine API Key and Base URL based on provider
    let (api_key, base_url) = match provider_id.as_str() {
        "openai" => {
            let key = api_key_override.or_else(|| {
                get_config_provider("openai").and_then(|p| p.get("apiKey")).and_then(|v| v.as_str()).map(|s| s.to_string())
                    .or_else(|| get_env_val("OPENAI_API_KEY"))
            }).ok_or("No OPENAI_API_KEY found")?;
            (key, "https://api.openai.com/v1/".to_string())
        },
        "anthropic" => {
            let key = api_key_override.or_else(|| {
                get_config_provider("anthropic").and_then(|p| p.get("apiKey")).and_then(|v| v.as_str()).map(|s| s.to_string())
                    .or_else(|| get_env_val("ANTHROPIC_API_KEY"))
            }).ok_or("No ANTHROPIC_API_KEY found")?;
            (key, "https://api.anthropic.com/v1/".to_string())
        },
        "google" => {
            let key = api_key_override.or_else(|| {
                get_config_provider("google").and_then(|p| p.get("apiKey")).and_then(|v| v.as_str()).map(|s| s.to_string())
                    .or_else(|| get_env_val("GEMINI_API_KEY"))
            }).ok_or("No GEMINI_API_KEY found")?;
            // Google uses a different structure, we'll handle URL later
            (key, String::new()) 
        },
        "openrouter" => {
            let key = api_key_override.or_else(|| {
                get_config_provider("openrouter").and_then(|p| p.get("apiKey")).and_then(|v| v.as_str()).map(|s| s.to_string())
                    .or_else(|| get_env_val("OPENROUTER_API_KEY"))
            }).ok_or("No OPENROUTER_API_KEY found")?;
            (key, "https://openrouter.ai/api/v1/".to_string())
        },
        _ => {
            // Dynamic or custom provider
            let provider = get_config_provider(&provider_id);
            
            let key = api_key_override.or_else(|| {
                provider.and_then(|p| p.get("apiKey")).and_then(|v| v.as_str()).map(|s| s.to_string())
                    .or_else(|| if provider_id == "custom" { get_env_val("CUSTOM_OPENAI_API_KEY") } else { None })
            }).ok_or(format!("No API key found for provider {}", provider_id))?;
                
            let mut url = base_url_override.or_else(|| {
                provider.and_then(|p| p.get("baseUrl")).and_then(|v| v.as_str()).map(|s| s.to_string())
                    .or_else(|| if provider_id == "custom" { get_env_val("CUSTOM_OPENAI_BASE_URL") } else { None })
            }).ok_or(format!("No Base URL found for provider {}", provider_id))?;
                
            let _api = provider.and_then(|p| p.get("api")).and_then(|v| v.as_str()).map(|s| s.to_string())
                .unwrap_or_else(|| "openai-completions".to_string());

            if !url.ends_with('/') {
                url.push('/');
            }
            (key, url)
        }
    };

    let res = match provider_id.as_str() {
        "google" => {
            let body = serde_json::json!({
                "contents": [{"parts": [{"text": "Hi"}]}]
            });
            let url = format!("https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}", model, api_key);
            client.post(&url)
                .json(&body)
                .send()
                .await
        },
        "anthropic" => {
            let body = serde_json::json!({
                "model": model,
                "messages": [{"role": "user", "content": "Hi"}],
                "max_tokens": 5
            });
            client.post(format!("{}messages", base_url))
                .header("x-api-key", api_key)
                .header("anthropic-version", "2023-06-01")
                .json(&body)
                .send()
                .await
        },
        _ => {
            // OpenAI style
            let body = serde_json::json!({
                "model": model,
                "stream": true,
                "temperature": 0.8,
                "messages": [{"role": "user", "content": "你好"}],
                "max_tokens": 5
            });
            let full_url = if base_url.contains("chat/completions") {
                base_url
            } else {
                format!("{}chat/completions", base_url)
            };
            client.post(full_url)
                .header("Authorization", format!("Bearer {}", api_key))
                .json(&body)
                .send()
                .await
        }
    };

    match res {
        Ok(response) => {
            if response.status().is_success() {
                Ok(true)
            } else {
                let status = response.status();
                let text = response.text().await.unwrap_or_default();
                Err(format!("HTTP Error {}: {}", status, text))
            }
        },
        Err(e) => Err(format!("Request failed: {}", e)),
    }
}

/// Tauri command: get OpenClaw home directory.
#[tauri::command]
pub fn get_openclaw_home() -> Option<String> {
    get_openclaw_dir().map(|d| d.to_string_lossy().to_string())
}

/// Tauri command: start the gateway daemon
#[tauri::command]
pub fn start_gateway() -> Result<(), String> {
    // try killing the old one first - match both binary name and run command strings
    let _ = Command::new("sh")
        .args(["-c", "pkill -9 -f 'openclaw-gateway'; pkill -9 -f 'openclaw gateway'"])
        .status();

    // Open log file in append mode and write startup marker
    use std::io::Write;
    let mut log_file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open("/tmp/openclaw-gateway.log")
        .map_err(|e| format!("Failed to open log file: {}", e))?;
    
    writeln!(log_file, "\n=== Starting gateway ===").map_err(|e| e.to_string())?;

    // Spawn new gateway in the background via sh to inherit PATH (for npm/brew openclaw installations)
    // Use full path to openclaw and redirect output properly
    let _status = Command::new("sh")
        .args([
            "-c", 
            "source ~/.zprofile 2>/dev/null; source ~/.profile 2>/dev/null; source ~/.zshrc 2>/dev/null; export PATH=/usr/local/bin:/opt/homebrew/bin:$PATH; OPENCLAW_DESKTOP_APP=1 nohup openclaw gateway run --bind loopback --port 18789 --force > /tmp/openclaw-gateway.log 2>&1 &"
        ])
        .spawn()
        .map_err(|e| format!("Failed to spawn gateway: {}", e))?;

    // Give it a moment to start
    std::thread::sleep(std::time::Duration::from_millis(500));

    Ok(())
}

/// Tauri command: stop the gateway daemon
#[tauri::command]
pub fn stop_gateway() -> Result<(), String> {
    let result = Command::new("sh")
        .args(["-c", "pkill -9 -f 'openclaw-gateway'; pkill -9 -f 'openclaw gateway'"])
        .status();
        
    match result {
        Ok(status) if status.success() => Ok(()),
        Ok(_) => Ok(()), // no processes matched - already stopped
        Err(e) => Err(format!("Failed to stop gateway: {}", e)),
    }
}

/// Tauri command: generate a new secure gateway token
#[tauri::command]
pub fn generate_gateway_token() -> String {
    let id = uuid::Uuid::new_v4();
    hex::encode(id.as_bytes())
}

/// Tauri command: read the last N lines from the gateway log file.
#[tauri::command]
pub fn read_gateway_logs(lines: Option<usize>) -> Result<String, String> {
    let log_path = "/tmp/openclaw-gateway.log";
    let content = fs::read_to_string(log_path)
        .unwrap_or_else(|_| String::new());

    let max_lines = lines.unwrap_or(200);
    let result: Vec<&str> = content.lines().rev().take(max_lines).collect::<Vec<_>>();
    let result: Vec<&str> = result.into_iter().rev().collect();
    Ok(result.join("\n"))
}

/// Tauri command: tail gateway logs from a given byte offset.
/// Returns { content, offset } so the frontend can keep track of position.
#[tauri::command]
pub fn tail_gateway_logs(offset: u64) -> Result<serde_json::Value, String> {
    let log_path = "/tmp/openclaw-gateway.log";
    let mut file = match std::fs::File::open(log_path) {
        Ok(f) => f,
        Err(_) => {
            // Log file doesn't exist yet – return empty with offset 0
            return Ok(serde_json::json!({ "content": "", "offset": 0u64 }));
        }
    };

    let file_len = file.seek(SeekFrom::End(0)).map_err(|e| e.to_string())?;

    // If the file was rotated/truncated, start from beginning
    let start = if offset > file_len { 0 } else { offset };

    file.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;

    let mut buf = Vec::new();
    file.read_to_end(&mut buf).map_err(|e| e.to_string())?;

    let content = String::from_utf8_lossy(&buf).to_string();
    Ok(serde_json::json!({ "content": content, "offset": file_len }))
}
