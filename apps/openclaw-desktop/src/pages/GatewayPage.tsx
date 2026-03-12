import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import { invoke } from '@tauri-apps/api/core';
import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Square,
  RotateCcw,
  Activity,
  Shield,
  Trash2,
  ArrowDownToLine,
  Eye,
  EyeOff,
  Copy,
  Check,
} from 'lucide-react';
import type { GatewayStatus } from '../types';

/** Strip ANSI escape codes from log lines for clean display. */
function stripAnsi(str: string): string {
  // eslint-disable-next-line no-control-regex
  return str.replace(/\x1B\[[0-9;]*[mGKHF]/g, '');
}

/** Color-code log lines by level keyword. */
function logLineClass(line: string): string {
  const l = line.toLowerCase();
  if (l.includes('error') || l.includes('err ')) return 'log-error';
  if (l.includes('warn')) return 'log-warn';
  if (l.includes('info')) return 'log-info';
  if (l.includes('debug')) return 'log-debug';
  return '';
}

interface TailResult {
  content: string;
  offset: number;
}

export function GatewayPage() {
  const { t } = useTranslation();
  const { gatewayStatus, setGatewayStatus } = useAppStore();

  const [token, setToken] = useState('');
  const [logLines, setLogLines] = useState<string[]>([]);
  const [autoScroll, setAutoScroll] = useState(true);
  const [logOffset, setLogOffset] = useState<number>(0);
  const [isChecking, setIsChecking] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [lastCheck, setLastCheck] = useState<string | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logEndRef = useRef<HTMLDivElement>(null);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // ── Gateway status ────────────────────────────────────────────────────
  const refreshStatus = useCallback(async () => {
    setIsChecking(true);
    try {
      const status = await invoke<GatewayStatus>('check_gateway_status');
      setGatewayStatus(status);
      setLastCheck(new Date().toLocaleTimeString());
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(() => setIsChecking(false), 600);
    }
  }, [setGatewayStatus]);

  // ── Token load ────────────────────────────────────────────────────────
  useEffect(() => {
    const loadToken = async () => {
      try {
        // 1. Check openclaw.json
        const configStr = await invoke<string>('read_config');
        const config = JSON.parse(configStr);
        if (config.gateway?.auth?.token) {
          setToken(config.gateway.auth.token);
          return;
        }

        // 2. Check .env
        const envContent = await invoke<string>('read_env_file');
        const tokenMatch = envContent.match(/OPENCLAW_GATEWAY_TOKEN=(.*)/);
        if (tokenMatch) setToken(tokenMatch[1].trim());
      } catch (e) {
        console.error('Failed to load token:', e);
      }
    };
    loadToken();
  }, []);

  // ── Initial log load ──────────────────────────────────────────────────
  useEffect(() => {
    const loadInitialLogs = async () => {
      try {
        const content = await invoke<string>('read_gateway_logs', { lines: 300 });
        if (content) {
          setLogLines(content.split('\n').map(stripAnsi));
        }
      } catch (_) {
        /* log file may not exist yet */
      }
    };
    loadInitialLogs();
  }, []);

  // ── Polling tail for new lines ────────────────────────────────────────
  useEffect(() => {
    // Get current file size first (offset for future polls)
    const initOffset = async () => {
      try {
        const res = await invoke<TailResult>('tail_gateway_logs', { offset: 0 });
        setLogOffset(res.offset);
      } catch (_) {}
    };
    initOffset();

    const interval = setInterval(async () => {
      try {
        const res = await invoke<TailResult>('tail_gateway_logs', { offset: logOffset });
        if (res.content) {
          const newLines = res.content.split('\n').filter(Boolean).map(stripAnsi);
          setLogLines(prev => {
            const combined = [...prev, ...newLines];
            // Keep at most 1000 lines to avoid memory growth
            return combined.length > 1000 ? combined.slice(combined.length - 1000) : combined;
          });
        }
        setLogOffset(res.offset);
      } catch (_) {}
    }, 1500);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logOffset]);

  // ── Auto-scroll ───────────────────────────────────────────────────────
  useEffect(() => {
    if (autoScroll && logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logLines, autoScroll]);

  const handleScroll = () => {
    const el = logContainerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
    setAutoScroll(atBottom);
  };

  // ── Gateway controls ──────────────────────────────────────────────────
  const handleStart = async () => {
    setError(null);
    setIsStarting(true);
    try {
      await invoke('start_gateway');
      setTimeout(refreshStatus, 1200);
    } catch (err) {
      console.error(err);
      setError(String(err));
    } finally {
      setIsStarting(false);
    }
  };

  const handleStop = async () => {
    setError(null);
    setIsStopping(true);
    try {
      await invoke('stop_gateway');
      setTimeout(refreshStatus, 1200);
    } catch (err) {
      console.error(err);
      setError(String(err));
    } finally {
      setIsStopping(false);
    }
  };

  const handleRestart = async () => {
    setError(null);
    setIsStopping(true);
    try {
      await invoke('stop_gateway');
      await new Promise(r => setTimeout(r, 500));
      setIsStopping(false);
      setIsStarting(true);
      await invoke('start_gateway');
      setTimeout(refreshStatus, 1200);
    } catch (err) {
      console.error(err);
      setError(String(err));
    } finally {
      setIsStarting(false);
      setIsStopping(false);
    }
  };

  const handleGenerateToken = async () => {
    try {
      const newToken = await invoke<string>('generate_gateway_token');
      setToken(newToken);

      // 1. Sync to openclaw.json (it often takes precedence)
      const configStr = await invoke<string>('read_config');
      const config = JSON.parse(configStr);
      if (!config.gateway) config.gateway = {};
      if (!config.gateway.auth) config.gateway.auth = {};
      config.gateway.auth.mode = 'token';
      config.gateway.auth.token = newToken;
      await invoke('write_config', { content: JSON.stringify(config, null, 2) });
      
      // 2. Also update .env for redundancy
      const envContent = await invoke<string>('read_env_file');
      const lines = envContent.split('\n').filter(l => !l.startsWith('OPENCLAW_GATEWAY_TOKEN='));
      lines.push(`OPENCLAW_GATEWAY_TOKEN=${newToken}`);
      await invoke('write_env_file', { content: lines.join('\n') });
    } catch (err) {
      console.error('Failed to generate/save token:', err);
    }
  };

  const handleCopyToken = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy token:', err);
    }
  };

  const handleClearLogs = () => setLogLines([]);

  const handleScrollToBottom = () => {
    setAutoScroll(true);
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    refreshStatus();
    const iv = setInterval(refreshStatus, 5000);
    return () => clearInterval(iv);
  }, [refreshStatus]);

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1>{t('gateway.title')}</h1>
      </div>

      {/* Status & Controls */}
      <div className="card" style={{ marginBottom: '24px' }}>
        <div className="card-header">
          <h3 className="card-title">{t('gateway.status')}</h3>
          <span className={`badge ${gatewayStatus.running ? 'badge-success' : 'badge-danger'}`}>
            <span className="badge-dot" />
            {gatewayStatus.running ? t('dashboard.running') : t('dashboard.stopped')}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', margin: '16px 0' }}>
          <div className="env-item">
            <span className="env-item-name">{t('gateway.port')}</span>
            <span style={{ color: 'var(--text-secondary)' }}>{gatewayStatus.port || 18789}</span>
          </div>
          <div className="env-item">
            <span className="env-item-name">{t('gateway.bind')}</span>
            <span style={{ color: 'var(--text-secondary)' }}>loopback</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          {!gatewayStatus.running ? (
            <button className="btn btn-primary" onClick={handleStart} disabled={isStarting}>
              <Play size={16} />
              {isStarting ? t('common.loading') : t('gateway.start')}
            </button>
          ) : (
            <>
              <button className="btn btn-danger" onClick={handleStop} disabled={isStopping}>
                <Square size={16} />
                {isStopping ? t('common.loading') : t('gateway.stop')}
              </button>
              <button className="btn btn-secondary" onClick={handleRestart} disabled={isStarting || isStopping}>
                <RotateCcw size={16} />
                {t('gateway.restart')}
              </button>
            </>
          )}
          <button className="btn btn-secondary" onClick={refreshStatus} disabled={isChecking}>
            <Activity size={16} className={isChecking ? 'animate-spin' : ''} />
            {isChecking ? t('common.loading') : t('gateway.healthCheck')}
          </button>
          {lastCheck && (
            <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', alignSelf: 'center' }}>
              上次检测: {lastCheck}
            </span>
          )}
        </div>
        {error && (
          <div style={{ 
            marginTop: '12px', 
            padding: '12px', 
            background: 'var(--color-danger-bg)', 
            borderRadius: 'var(--radius-sm)',
            color: 'var(--color-danger)',
            fontSize: '13px'
          }}>
            {error}
          </div>
        )}
      </div>

      {/* Token */}
      <div className="card" style={{ marginBottom: '24px' }}>
        <div className="card-header">
          <h3 className="card-title">{t('gateway.authMode')}</h3>
        </div>
        <div className="form-section">
          <div className="input-group">
            <label>{t('gateway.token')}</label>
            <div className="input-with-action">
              <div style={{ position: 'relative', flex: 1 }}>
                <input
                  className="input"
                  type={showToken ? 'text' : 'password'}
                  placeholder="Gateway Token"
                  value={token}
                  readOnly
                  style={{ paddingRight: '80px' }}
                />
                <div style={{ 
                  position: 'absolute', 
                  right: '8px', 
                  top: '50%', 
                  transform: 'translateY(-50%)',
                  display: 'flex',
                  gap: '4px'
                }}>
                  <button 
                    className="btn btn-ghost btn-icon btn-sm" 
                    onClick={() => setShowToken(!showToken)}
                    title={showToken ? t('common.hidePassword') : t('common.showPassword')}
                    style={{ width: '32px', height: '32px' }}
                  >
                    {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                  <button 
                    className="btn btn-ghost btn-icon btn-sm" 
                    onClick={handleCopyToken}
                    title={t('common.copy')}
                    style={{ width: '32px', height: '32px', color: copied ? 'var(--color-success)' : 'inherit' }}
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={handleGenerateToken}>
                <Shield size={14} />
                {t('gateway.generateToken')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Logs */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            {t('gateway.logs')}
            {gatewayStatus.running && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  marginLeft: '10px',
                  fontSize: '11px',
                  color: 'var(--success)',
                  fontWeight: 500,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: 'var(--success)',
                    display: 'inline-block',
                    animation: 'pulse 1.5s infinite',
                  }}
                />
                LIVE
              </span>
            )}
          </h3>
          <div style={{ display: 'flex', gap: '8px' }}>
            {!autoScroll && (
              <button className="btn btn-secondary btn-sm" onClick={handleScrollToBottom} title="Scroll to bottom">
                <ArrowDownToLine size={13} />
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={handleClearLogs} title="Clear logs">
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div
          ref={logContainerRef}
          className="log-viewer"
          onScroll={handleScroll}
          style={{ maxHeight: '380px', overflowY: 'auto' }}
        >
          {logLines.length === 0 ? (
            <div className="log-line" style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
              {gatewayStatus.running
                ? t('gateway.waitingForLogs')
                : t('gateway.logsPlaceholder')}
            </div>
          ) : (
            logLines.map((line, i) => (
              <div key={i} className={`log-line ${logLineClass(line)}`}>
                {line || '\u00A0'}
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>
      </div>
    </div>
  );
}
