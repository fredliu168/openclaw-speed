/// Type definitions mirroring the Rust backend types.

export interface DepStatus {
  name: string;
  installed: boolean;
  version: string | null;
  path: string | null;
  required_version: string | null;
  meets_requirement: boolean;
}

export interface EnvironmentStatus {
  node: DepStatus;
  npm: DepStatus;
  openclaw: DepStatus;
  config_dir: string | null;
  platform: string;
  arch: string;
}

export interface ModelProvider {
  id: string;
  name: string;
  env_key: string;
  base_url_key: string | null;
  api_key?: string;
  base_url?: string;
  is_custom: boolean;
  configured: boolean;
  models: ModelInfo[];
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  description: string | null;
}

export interface GatewayStatus {
  running: boolean;
  pid: number | null;
  port: number | null;
  uptime_secs: number | null;
}

export interface OpenClawConfig {
  agent?: {
    model?: string;
  };
  gateway?: {
    port?: number;
    bind?: string;
  };
  channels?: Record<string, unknown>;
  [key: string]: unknown;
}

export type Theme = 'light' | 'dark' | 'system';
export type SetupStep = 'welcome' | 'env-check' | 'install' | 'model-config' | 'complete';
export type Page = 'setup' | 'dashboard' | 'models' | 'channels' | 'gateway' | 'settings' | 'webchat' | 'about';
