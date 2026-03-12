import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import { invoke } from '@tauri-apps/api/core';
import { useEffect } from 'react';
import {
  Server,
  Bot,
  Radio,
  Play,
  Square,
  RotateCcw,
  ExternalLink,
  FileText,
} from 'lucide-react';
import type { GatewayStatus } from '../types';

export function Dashboard() {
  const { t } = useTranslation();
  const { gatewayStatus, setGatewayStatus, selectedModel, setCurrentPage, config, refreshConfig } = useAppStore();

  const connectedChannelsCount = config.channels 
    ? Object.values(config.channels).filter((c: any) => c && c.enabled !== false).length 
    : 0;

  const refreshStatus = async () => {
    try {
      const status = await invoke<GatewayStatus>('check_gateway_status');
      setGatewayStatus(status);
      await refreshConfig();
    } catch (err) {
      console.error('check_gateway_status failed:', err);
    }
  };

  const handleStart = async () => {
    try {
      await invoke('start_gateway');
      setTimeout(refreshStatus, 1000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleStop = async () => {
    try {
      await invoke('stop_gateway');
      setTimeout(refreshStatus, 1000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRestart = async () => {
    try {
      await invoke('stop_gateway');
      await new Promise(r => setTimeout(r, 500));
      await invoke('start_gateway');
      setTimeout(refreshStatus, 1000);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    refreshStatus();
    const interval = setInterval(refreshStatus, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1>{t('dashboard.title')}</h1>
      </div>

      {/* Stats Grid */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">
            <Server size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
            {t('dashboard.gatewayStatus')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="stat-value">
              {gatewayStatus.running ? t('dashboard.running') : t('dashboard.stopped')}
            </span>
            <span className={`badge ${gatewayStatus.running ? 'badge-success' : 'badge-danger'}`}>
              <span className="badge-dot" />
              {gatewayStatus.running ? `Port ${gatewayStatus.port || 18789}` : 'Offline'}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <Bot size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
            {t('dashboard.currentModel')}
          </div>
          <div className="stat-value" style={{ fontSize: '16px' }}>
            {selectedModel ? selectedModel.split('/').pop() : t('dashboard.notConfigured')}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <Radio size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
            {t('dashboard.connectedChannels')}
          </div>
          <div className="stat-value">{connectedChannelsCount}</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">{t('dashboard.quickActions')}</h3>
        </div>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {!gatewayStatus.running ? (
            <button className="btn btn-primary" onClick={handleStart}>
              <Play size={16} />
              {t('dashboard.startGateway')}
            </button>
          ) : (
            <>
              <button className="btn btn-danger" onClick={handleStop}>
                <Square size={16} />
                {t('dashboard.stopGateway')}
              </button>
              <button className="btn btn-secondary" onClick={handleRestart}>
                <RotateCcw size={16} />
                {t('dashboard.restartGateway')}
              </button>
            </>
          )}
          <button className="btn btn-secondary" onClick={() => setCurrentPage('models')}>
            <Bot size={16} />
            {t('nav.models')}
          </button>
          <button className="btn btn-secondary" onClick={() => setCurrentPage('webchat')}>
            <ExternalLink size={16} />
            {t('dashboard.openWebChat')}
          </button>
          <button className="btn btn-secondary" onClick={() => setCurrentPage('gateway')}>
            <FileText size={16} />
            {t('dashboard.viewLogs')}
          </button>
        </div>
      </div>
    </div>
  );
}
