import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import {
  MessageSquare,
  Send,
  Hash,
  MessageCircle,
  Globe,
  Radio,
  Users,
  Layout,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';

interface ChannelDef {
  id: string;
  nameKey: string;
  icon: typeof MessageSquare;
  category: 'im' | 'enterprise' | 'other';
  color: string;
}

const channelDefs: ChannelDef[] = [
  { id: 'qqbot', nameKey: 'channels.qqbot', icon: Layout, category: 'im', color: '#12B7F5' },
  { id: 'feishu', nameKey: 'channels.feishu', icon: MessageSquare, category: 'enterprise', color: '#3370FF' },
  { id: 'whatsapp', nameKey: 'channels.whatsapp', icon: MessageCircle, category: 'im', color: '#25D366' },
  { id: 'telegram', nameKey: 'channels.telegram', icon: Send, category: 'im', color: '#0088cc' },
  { id: 'signal', nameKey: 'channels.signal', icon: MessageSquare, category: 'im', color: '#3A76F0' },
  { id: 'discord', nameKey: 'channels.discord', icon: Hash, category: 'enterprise', color: '#5865F2' },
  { id: 'slack', nameKey: 'channels.slack', icon: Hash, category: 'enterprise', color: '#4A154B' },
  { id: 'teams', nameKey: 'channels.teams', icon: Users, category: 'enterprise', color: '#6264A7' },
  { id: 'webchat', nameKey: 'channels.webchat', icon: Globe, category: 'other', color: '#f97316' },
  { id: 'matrix', nameKey: 'channels.matrix', icon: Radio, category: 'other', color: '#0DBD8B' },
];

export function ChannelsPage() {
  const { t } = useTranslation();
  const { setCurrentPage, setWebChatTab } = useAppStore();
  const [enabledChannels, setEnabledChannels] = useState<string[]>([]);
  const [channelConfigs, setChannelConfigs] = useState<Record<string, any>>({});

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const configStr = await invoke<string>('read_config');
        if (configStr) {
          const config = JSON.parse(configStr);
          const channelConfig = config.channels || {};
          setChannelConfigs(channelConfig);
          const enabled = Object.keys(channelConfig).filter(key => channelConfig[key].enabled !== false);
          setEnabledChannels(enabled);
        }
      } catch (err) {
        console.error('Failed to load channel config:', err);
      }
    };
    loadConfig();
  }, []);

  const categories = [
    { key: 'im', label: t('channels.categoryIm') },
    { key: 'enterprise', label: t('channels.categoryEnterprise') },
    { key: 'other', label: t('channels.categoryOther') },
  ];

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1>{t('channels.title')}</h1>
        <p>{t('channels.subtitle')}</p>
      </div>

      {categories.map(cat => {
        const channels = channelDefs.filter(c => c.category === cat.key);
        if (channels.length === 0) return null;
        return (
          <div key={cat.key} style={{ marginBottom: '32px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {cat.label}
            </h3>
            <div className="card-grid">
              {channels.map(channel => {
                const Icon = channel.icon;
                const isEnabled = channel.id === 'webchat' ? true : enabledChannels.includes(channel.id);
                return (
                  <div key={channel.id} className="provider-card">
                    <div className="provider-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                          width: 40,
                          height: 40,
                          borderRadius: 'var(--radius-md)',
                          background: channel.color + '20',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                          <Icon size={20} style={{ color: channel.color }} />
                        </div>
                        <div style={{ fontWeight: 600 }}>{t(channel.nameKey)}</div>
                      </div>
                      <span className={`badge ${isEnabled ? 'badge-success' : 'badge-warning'}`}>
                        <span className="badge-dot" />
                        {isEnabled ? t('channels.enabled') : t('channels.disabled')}
                      </span>
                    </div>

                    {isEnabled && (
                      <div style={{ 
                        marginTop: '12px', 
                        padding: '8px', 
                        background: 'var(--bg-app)', 
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '12px',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)'
                      }}>
                        {(() => {
                          const conf = channelConfigs[channel.id];
                          if (channel.id === 'feishu' && conf.accounts) {
                            const main = conf.accounts.main;
                            return (
                              <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                  <span>Bot:</span>
                                  <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{main?.botName || '-'}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                  <span>App ID:</span>
                                  <span style={{ color: 'var(--text-primary)', fontFamily: 'monospace' }}>{main?.appId?.slice(0, 8)}...</span>
                                </div>
                              </>
                            );
                          }
                          if (channel.id === 'qqbot' && conf.appId) {
                            return (
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>App ID:</span>
                                <span style={{ color: 'var(--text-primary)', fontFamily: 'monospace' }}>{conf.appId}</span>
                              </div>
                            );
                          }
                          return <div style={{ fontStyle: 'italic' }}>{t('channels.configured')}</div>;
                        })()}
                      </div>
                    )}

                    <button 
                      className="btn btn-secondary btn-sm" 
                      style={{ marginTop: '12px', width: '100%' }}
                      onClick={() => {
                        setWebChatTab('channels');
                        setCurrentPage('webchat');
                      }}
                    >
                      {t('channels.configure')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
