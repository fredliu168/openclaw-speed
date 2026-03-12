import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import type {
  EnvironmentStatus,
  GatewayStatus,
  ModelProvider,
  OpenClawConfig,
  Theme,
  Page,
  SetupStep,
} from '../types';

interface AppState {
  // Navigation
  currentPage: Page;
  setCurrentPage: (page: Page) => void;
  webChatTab: string;
  setWebChatTab: (tab: string) => void;

  // Setup wizard
  setupStep: SetupStep;
  setSetupStep: (step: SetupStep) => void;
  setupCompleted: boolean;
  setSetupCompleted: (completed: boolean) => void;

  // Environment
  envStatus: EnvironmentStatus | null;
  setEnvStatus: (status: EnvironmentStatus) => void;

  // Gateway
  gatewayStatus: GatewayStatus;
  setGatewayStatus: (status: GatewayStatus) => void;

  // Models
  providers: ModelProvider[];
  setProviders: (providers: ModelProvider[]) => void;
  selectedModel: string | null;
  setSelectedModel: (model: string | null) => void;

  // Config
  config: OpenClawConfig;
  setConfig: (config: OpenClawConfig) => void;
  refreshConfig: () => Promise<void>;

  // UI prefrences
  theme: Theme;
  setTheme: (theme: Theme) => void;
  language: string;
  setLanguage: (lang: string) => void;

  // Install progress
  installProgress: number;
  setInstallProgress: (progress: number) => void;
  installLog: string[];
  addInstallLog: (line: string) => void;
  clearInstallLog: () => void;
  isInstalling: boolean;
  setIsInstalling: (installing: boolean) => void;
}

import { persist } from 'zustand/middleware';

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      // Navigation
      currentPage: 'setup',
      setCurrentPage: (page) => set({ currentPage: page }),
      webChatTab: 'chat',
      setWebChatTab: (tab) => set({ webChatTab: tab }),

      // Setup wizard
      setupStep: 'welcome',
      setSetupStep: (step) => set({ setupStep: step }),
      setupCompleted: false,
      setSetupCompleted: (completed) => set({ setupCompleted: completed }),

      // Environment
      envStatus: null,
      setEnvStatus: (status) => set({ envStatus: status }),

      // Gateway
      gatewayStatus: { running: false, pid: null, port: null, uptime_secs: null },
      setGatewayStatus: (status) => set({ gatewayStatus: status }),

      // Models
      providers: [],
      setProviders: (providers) => set({ providers }),
      selectedModel: null,
      setSelectedModel: (model) => set({ selectedModel: model }),

      // Config
      config: {},
      setConfig: (config) => set({ config }),
      refreshConfig: async () => {
        try {
          const configStr = await invoke<string>('read_config');
          if (configStr) {
            const config = JSON.parse(configStr);
            const primaryModel = config.agents?.defaults?.model?.primary || null;
            set({ config, selectedModel: primaryModel });
          }
        } catch (err) {
          console.error('Failed to refresh config in store:', err);
        }
      },

      // UI
      theme: 'system',
      setTheme: (theme) => set({ theme }),
      language: 'zh',
      setLanguage: (lang) => set({ language: lang }),

      // Install
      installProgress: 0,
      setInstallProgress: (progress) => set({ installProgress: progress }),
      installLog: [],
      addInstallLog: (line) =>
        set((state) => ({ installLog: [...state.installLog, line] })),
      clearInstallLog: () => set({ installLog: [] }),
      isInstalling: false,
      setIsInstalling: (installing) => set({ isInstalling: installing }),
    }),
    {
      name: 'openclaw-app-storage',
      partialize: (state) => ({ 
        theme: state.theme, 
        language: state.language, 
        setupCompleted: state.setupCompleted,
        selectedModel: state.selectedModel
      }),
    }
  )
);
