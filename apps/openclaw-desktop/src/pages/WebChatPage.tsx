import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import { Play, Settings, AlertCircle } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { useState, useEffect } from 'react';

export function WebChatPage() {
  const { t } = useTranslation();
  const { gatewayStatus, setGatewayStatus, setCurrentPage, theme, webChatTab } = useAppStore();
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load token from config or .env
  useEffect(() => {
    const loadToken = async () => {
      try {
        // 1. Check openclaw.json first
        const configStr = await invoke<string>('read_config');
        const config = JSON.parse(configStr);
        if (config.gateway?.auth?.token) {
          setToken(config.gateway.auth.token);
          setIsLoading(false);
          return;
        }

        // 2. Fallback to .env
        const envContent = await invoke<string>('read_env_file');
        const tokenMatch = envContent.match(/OPENCLAW_GATEWAY_TOKEN=(.*)/);
        if (tokenMatch) {
          setToken(tokenMatch[1].trim());
        } else {
          setToken('');
        }
      } catch (e) {
        console.error('Failed to load token:', e);
        setToken('');
      } finally {
        setIsLoading(false);
      }
    };
    loadToken();
  }, []);

  const handleStart = async () => {
    try {
      await invoke('start_gateway');
      setTimeout(async () => {
        const status = await invoke<any>('check_gateway_status');
        setGatewayStatus(status);
      }, 1500);
    } catch (err) {
      console.error(err);
    }
  };

  // Check gateway status periodically
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const status = await invoke<any>('check_gateway_status');
        setGatewayStatus(status);
      } catch (e) {
        console.error('Failed to check gateway status:', e);
      }
    };
    
    // Check immediately
    checkStatus();
    
    // Then check every 3 seconds
    const interval = setInterval(checkStatus, 3000);
    return () => clearInterval(interval);
  }, [setGatewayStatus]);

  // 1. Loading state
  if (isLoading) {
    return (
      <div className="animate-fade-in" style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner" />
      </div>
    );
  }

  // 2. Gateway not running
  if (!gatewayStatus.running) {
    return (
      <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '20px' }}>
        <div style={{ background: 'var(--bg-elevated)', padding: '32px', borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-lg)', maxWidth: '400px' }}>
          <h2 style={{ marginBottom: '16px' }}>{t('dashboard.gatewayStatus')}: {t('dashboard.stopped')}</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
            {t('webchat.requiresGateway')}
          </p>
          <button className="btn btn-primary" onClick={handleStart} style={{ width: '100%' }}>
            <Play size={16} />
            {t('dashboard.startGateway')}
          </button>
        </div>
      </div>
    );
  }

  // 3. Token not configured
  if (!token) {
    return (
      <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '20px' }}>
        <div style={{ background: 'var(--bg-elevated)', padding: '32px', borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-lg)', maxWidth: '400px' }}>
          <AlertCircle size={48} color="var(--warning)" style={{ marginBottom: '16px' }} />
          <h2 style={{ marginBottom: '12px' }}>{t('gateway.tokenRequired')}</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
            {t('webchat.tokenMissingDesc')}
          </p>
          <button className="btn btn-secondary" onClick={() => setCurrentPage('gateway')} style={{ width: '100%' }}>
            <Settings size={16} />
            {t('gateway.goToConfig')}
          </button>
        </div>
      </div>
    );
  }

  // 4. Ready to chat
  const iframeBaseUrl = `http://127.0.0.1:${gatewayStatus.port || 18789}`;
  const path = webChatTab === 'chat' ? '/' : `/${webChatTab}`;
  const iframeUrl = `${iframeBaseUrl}${path}#token=${encodeURIComponent(token)}&theme=${theme}`;

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <iframe 
        src={iframeUrl} 
        style={{ 
          flex: 1, 
          width: '100%', 
          border: 'none',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: 'var(--bg-elevated)',
        }} 
        title="OpenClaw Web UI"
      />
    </div>
  );
}
