import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import { invoke } from '@tauri-apps/api/core';
import {
  CheckCircle,
  XCircle,
  AlertTriangle,
  Loader,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import type { EnvironmentStatus, ModelProvider } from '../types';
import { useEffect, useState } from 'react';

export function SetupWizard() {
  const { t } = useTranslation();
  const {
    setupStep, setSetupStep,
    envStatus, setEnvStatus,
    providers, setProviders,
    selectedModel, setSelectedModel,
    setSetupCompleted, setCurrentPage,
    installLog, addInstallLog, clearInstallLog,
    installProgress, setInstallProgress,
    isInstalling, setIsInstalling,
  } = useAppStore();

  const [checking, setChecking] = useState(false);

  const steps = ['welcome', 'env-check', 'install', 'model-config', 'complete'] as const;
  const stepIndex = steps.indexOf(setupStep);

  const checkEnv = async () => {
    setChecking(true);
    try {
      const status = await invoke<EnvironmentStatus>('check_environment');
      setEnvStatus(status);
    } catch (err) {
      console.error('check_environment failed:', err);
    }
    setChecking(false);
  };

  const startInstall = async () => {
    setIsInstalling(true);
    clearInstallLog();
    setInstallProgress(0);

    // Simulate install steps (real implementation would use tauri shell commands)
    const installSteps = [
      { msg: t('setup.checkNode'), progress: 10 },
      { msg: t('setup.nodeReady', { version: envStatus?.node.version || 'v22.x' }), progress: 25 },
      { msg: t('setup.installCli'), progress: 30 },
      { msg: '$ npm install -g openclaw@latest', progress: 40 },
      { msg: t('setup.downloading'), progress: 60 },
      { msg: '✅ openclaw@latest ' + t('common.success'), progress: 80 },
      { msg: t('setup.configDaemon'), progress: 90 },
      { msg: t('setup.installComplete'), progress: 100 },
    ];

    for (const step of installSteps) {
      await new Promise(resolve => setTimeout(resolve, 600));
      addInstallLog(step.msg);
      setInstallProgress(step.progress);
    }

    setIsInstalling(false);
  };

  const loadProviders = async () => {
    try {
      const p = await invoke<ModelProvider[]>('get_model_providers');
      setProviders(p);
    } catch (err) {
      console.error('get_model_providers failed:', err);
    }
  };

  useEffect(() => {
    if (setupStep === 'env-check') checkEnv();
    if (setupStep === 'install' && !isInstalling && installProgress === 0) startInstall();
    if (setupStep === 'model-config') loadProviders();
  }, [setupStep]);

  const goNext = async () => {
    // Save model config when leaving model-config step
    if (setupStep === 'model-config' && selectedModel) {
      try {
        const configStr = await invoke<string>('read_config');
        const config = configStr ? JSON.parse(configStr) : {};
        if (!config.agents) config.agents = {};
        if (!config.agents.defaults) config.agents.defaults = {};
        if (!config.agents.defaults.model) config.agents.defaults.model = {};
        config.agents.defaults.model.primary = selectedModel;
        await invoke('write_config', { content: JSON.stringify(config, null, 2) });
      } catch (err) {
        console.error('Failed to save model config:', err);
      }
    }
    const next = steps[stepIndex + 1];
    if (next) setSetupStep(next);
  };

  const goBack = () => {
    const prev = steps[stepIndex - 1];
    if (prev) setSetupStep(prev);
  };

  const finishSetup = async () => {
    // Save model config before finishing setup
    if (selectedModel) {
      try {
        const configStr = await invoke<string>('read_config');
        const config = configStr ? JSON.parse(configStr) : {};
        if (!config.agents) config.agents = {};
        if (!config.agents.defaults) config.agents.defaults = {};
        if (!config.agents.defaults.model) config.agents.defaults.model = {};
        config.agents.defaults.model.primary = selectedModel;
        await invoke('write_config', { content: JSON.stringify(config, null, 2) });
      } catch (err) {
        console.error('Failed to save model config:', err);
      }
    }
    setSetupCompleted(true);
    setCurrentPage('dashboard');
  };

  return (
    <div className="setup-container">
      <div className="setup-card animate-fade-in">
        {/* Step indicators */}
        <div className="setup-steps">
          {steps.map((step, i) => (
            <div key={step} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div className={`setup-step-dot ${
                i === stepIndex ? 'active' : i < stepIndex ? 'completed' : ''
              }`} />
              {i < steps.length - 1 && (
                <div className={`setup-step-line ${i < stepIndex ? 'completed' : ''}`} />
              )}
            </div>
          ))}
        </div>

        {/* Step content */}
        {setupStep === 'welcome' && (
          <div className="setup-welcome animate-fade-in">
            <div className="logo">
              <img src="/openclaw.png" alt="Logo" style={{ width: '80px', height: '80px', objectFit: 'contain' }} />
            </div>
            <h1>{t('setup.title')}</h1>
            <p>{t('setup.subtitle')}</p>
            <button className="btn btn-primary btn-lg" onClick={goNext} style={{ width: '100%' }}>
              {t('setup.startSetup')}
              <ArrowRight size={18} />
            </button>
          </div>
        )}

        {setupStep === 'env-check' && (
          <div className="animate-fade-in">
            <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '24px' }}>
              {t('setup.stepEnvCheck')}
            </h2>
            {checking ? (
              <div style={{ textAlign: 'center', padding: '32px' }}>
                <Loader size={32} className="animate-spin" style={{ color: 'var(--color-primary)', margin: '0 auto' }} />
                <p style={{ marginTop: '16px', color: 'var(--text-secondary)' }}>{t('setup.checking')}</p>
              </div>
            ) : envStatus ? (
              <div className="env-list">
                <EnvItem
                  name={t('env.nodeJs')}
                  status={envStatus.node}
                  required="22.12.0"
                />
                <EnvItem name={t('env.npm')} status={envStatus.npm} />
                <EnvItem name={t('env.openclawCli')} status={envStatus.openclaw} />
                <div className="env-item">
                  <div className="env-item-info">
                    <span className="env-item-name">{t('env.platform')}</span>
                  </div>
                  <span className="badge badge-info">{envStatus.platform} / {envStatus.arch}</span>
                </div>
              </div>
            ) : null}
            <div className="setup-actions">
              <button className="btn btn-secondary" onClick={goBack}>
                <ArrowLeft size={16} />
                {t('setup.back')}
              </button>
              <button className="btn btn-primary" onClick={goNext} disabled={checking}>
                {t('setup.next')}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {setupStep === 'install' && (
          <div className="animate-fade-in">
            <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '24px' }}>
              {t('setup.stepInstall')}
            </h2>
            <div className="progress-bar" style={{ marginBottom: '16px' }}>
              <div className="progress-bar-fill" style={{ width: `${installProgress}%` }} />
            </div>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              {installProgress < 100 ? t('setup.installing') : t('setup.installSuccess')}
            </p>
            <div className="log-viewer">
              {installLog.map((line, i) => (
                <div key={i} className={`log-line ${
                  line.startsWith('✅') ? 'success' : line.startsWith('❌') ? 'error' : ''
                }`}>
                  {line}
                </div>
              ))}
            </div>
            <div className="setup-actions">
              <button className="btn btn-secondary" onClick={goBack} disabled={isInstalling}>
                <ArrowLeft size={16} />
                {t('setup.back')}
              </button>
              <button className="btn btn-primary" onClick={goNext} disabled={isInstalling || installProgress < 100}>
                {t('setup.next')}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {setupStep === 'model-config' && (
          <div className="animate-fade-in">
            <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '8px' }}>
              {t('setup.stepModelConfig')}
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px', fontSize: '14px' }}>
              {t('models.subtitle')}
            </p>
            <div style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '12px', 
              marginBottom: '16px',
              maxHeight: '400px',
              overflowY: 'auto',
              paddingRight: '8px'
            }}>
              {providers.map(provider => (
                <ModelProviderQuickCard
                  key={provider.id}
                  provider={provider}
                  selected={selectedModel?.startsWith(provider.id + '/') || false}
                  onSelectModel={(modelId) => setSelectedModel(modelId)}
                />
              ))}
            </div>
            <div className="setup-actions">
              <button className="btn btn-secondary" onClick={goBack}>
                <ArrowLeft size={16} />
                {t('setup.back')}
              </button>
              <button className="btn btn-ghost" onClick={goNext}>
                {t('setup.skip')}
              </button>
              <button className="btn btn-primary" onClick={goNext}>
                {t('setup.next')}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {setupStep === 'complete' && (
          <div className="setup-welcome animate-fade-in">
            <div className="logo">
              <img src="/openclaw.png" alt="Logo" style={{ width: '80px', height: '80px', objectFit: 'contain' }} />
            </div>
            <h1>{t('setup.installSuccess')}</h1>
            <p>{t('setup.readyToUse')}</p>
            <button className="btn btn-primary btn-lg" onClick={finishSetup} style={{ width: '100%' }}>
              {t('setup.finish')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function EnvItem({ name, status, required }: {
  name: string;
  status: { installed: boolean; version: string | null; meets_requirement: boolean };
  required?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="env-item">
      <div className="env-item-info">
        {status.installed && status.meets_requirement ? (
          <CheckCircle size={18} style={{ color: 'var(--color-success)' }} />
        ) : status.installed ? (
          <AlertTriangle size={18} style={{ color: 'var(--color-warning)' }} />
        ) : (
          <XCircle size={18} style={{ color: 'var(--color-danger)' }} />
        )}
        <span className="env-item-name">{name}</span>
        {status.version && (
          <span className="env-item-version">{status.version}</span>
        )}
      </div>
      <span className={`badge ${
        status.installed && status.meets_requirement ? 'badge-success' :
        status.installed ? 'badge-warning' : 'badge-danger'
      }`}>
        <span className="badge-dot" />
        {status.installed
          ? (status.meets_requirement ? t('env.installed') : t('env.versionLow', { version: required }))
          : t('env.notInstalled')
        }
      </span>
    </div>
  );
}

function ModelProviderQuickCard({ provider, selected, onSelectModel }: {
  provider: ModelProvider;
  selected: boolean;
  onSelectModel: (id: string) => void;
}) {
  const { t } = useTranslation();
  const defaultModel = provider.models[0];
  return (
    <div
      className={`provider-card ${selected ? 'selected' : ''}`}
      onClick={() => defaultModel && onSelectModel(defaultModel.id)}
    >
      <div className="provider-card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className={`provider-icon ${provider.id}`}>
            {provider.name.charAt(0)}
          </div>
          <div>
            <div style={{ fontWeight: 600 }}>{provider.name}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              {t('models.availableCount', { count: provider.models.length })}
            </div>
          </div>
        </div>
        {provider.configured && (
          <span className="badge badge-success">
            <span className="badge-dot" />
            {t('models.configured')}
          </span>
        )}
      </div>
      {defaultModel && (
        <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          {t('models.recommendedPrefix')}<strong style={{ color: 'var(--text-primary)' }}>{defaultModel.name}</strong>
          {defaultModel.description && ` — ${defaultModel.description}`}
        </div>
      )}
    </div>
  );
}
