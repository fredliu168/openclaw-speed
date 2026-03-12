import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Save,
  Star,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ModelProvider } from '../types';

export function ModelsPage() {
  const { t } = useTranslation();
  const { providers, setProviders, selectedModel, setSelectedModel, refreshConfig } = useAppStore();
  const [expandedProvider, setExpandedProvider] = useState<string | null>(null);
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({});
  const [keyVisibility, setKeyVisibility] = useState<Record<string, boolean>>({});
  const [baseUrls, setBaseUrls] = useState<Record<string, string>>({});
  const [customModelIds, setCustomModelIds] = useState<Record<string, string>>({});
  const [testingModel, setTestingModel] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, 'success' | 'error' | null>>({});
  
  // Add channel state
  const [showAddChannel, setShowAddChannel] = useState(false);
  const [newChannelId, setNewChannelId] = useState('');
  const [newChannelName, setNewChannelName] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [newApiKey, setNewApiKey] = useState('');
  const [newModelId, setNewModelId] = useState('');

  const loadProviders = useCallback(async () => {
    try {
      const p = await invoke<ModelProvider[]>('get_model_providers');
      setProviders(p);

      // Load existing values from .env (for legacy/env-based ones)
      const envContent = await invoke<string>('read_env_file');
      const envLines = envContent.split('\n');
      const envMap: Record<string, string> = {};
      envLines.forEach(line => {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
          const [k, ...v] = trimmed.split('=');
          envMap[k.trim()] = v.join('=').trim();
        }
      });

      const newApiKeys: Record<string, string> = {};
      const newBaseUrls: Record<string, string> = {};
      const newCustomModels: Record<string, string> = {};

      p.forEach(provider => {
        // Priority 1: Direct from Rust (populated from openclaw.json or .env)
        if (provider.api_key) {
          newApiKeys[provider.id] = provider.api_key;
        } else if (provider.env_key && envMap[provider.env_key]) {
          newApiKeys[provider.id] = envMap[provider.env_key];
        }

        if (provider.base_url) {
          newBaseUrls[provider.id] = provider.base_url;
        } else if (provider.base_url_key && envMap[provider.base_url_key]) {
          newBaseUrls[provider.id] = envMap[provider.base_url_key];
        }

        // Handle custom model ID display
        if (provider.is_custom) {
          // Check if current selected model belongs to this provider
          if (selectedModel?.startsWith(provider.id + '/')) {
            newCustomModels[provider.id] = selectedModel.split('/').pop() || '';
          } else {
            const model = provider.models[0];
            if (model) {
              newCustomModels[provider.id] = model.id.split('/').pop() || '';
            }
          }
        }
      });

      setApiKeys(newApiKeys);
      setBaseUrls(newBaseUrls);
      setCustomModelIds(newCustomModels);
    } catch (err) {
      console.error(err);
    }
  }, [selectedModel, setProviders]);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]); // Reload if selected model changes externally

  const toggleVisibility = (id: string) => {
    setKeyVisibility(v => ({ ...v, [id]: !v[id] }));
  };

  const handleSaveKey = async (provider: ModelProvider) => {
    const key = apiKeys[provider.id];
    const baseUrl = baseUrls[provider.id];
    
    try {
      // Save custom providers (both hardcoded 'custom' and dynamic ones) to openclaw.json
      if (provider.is_custom) {
        const configStr = await invoke<string>('read_config');
        const config = configStr ? JSON.parse(configStr) : {};
        if (!config.models) config.models = {};
        if (!config.models.providers) config.models.providers = {};
        
        if (!config.models.providers[provider.id]) {
          config.models.providers[provider.id] = {};
        }
        
        const p = config.models.providers[provider.id];
        if (key) p.apiKey = key;
        if (baseUrl) p.baseUrl = baseUrl;
        p.api = "openai-completions";
        
        // Save model if custom
        let modelIdToSetDefault = null;
        if (provider.is_custom && customModelIds[provider.id]) {
          const mId = customModelIds[provider.id];
          p.models = [
            { id: mId, name: mId }
          ];
          // Also set as default model when saving custom model
          modelIdToSetDefault = `${provider.id}/${mId}`;
        }
        
        // Set default model for this custom provider
        if (modelIdToSetDefault) {
          if (!config.agents) config.agents = {};
          if (!config.agents.defaults) config.agents.defaults = {};
          if (!config.agents.defaults.model) config.agents.defaults.model = {};
          config.agents.defaults.model.primary = modelIdToSetDefault;
          setSelectedModel(modelIdToSetDefault);
        }
        
        await invoke('write_config', { content: JSON.stringify(config, null, 2) });
      } else if (provider.env_key) {
        // Legacy .env saving for default non-custom providers (OpenAI, Anthropic, etc)
        const envContent = await invoke<string>('read_env_file');
        let lines = envContent.split('\n');
        
        if (key) {
          lines = lines.filter(l => !l.startsWith(provider.env_key + '='));
          lines.push(`${provider.env_key}=${key}`);
        }
        
        await invoke('write_env_file', { content: lines.join('\n') });
      }

      await loadProviders();
      await refreshConfig();
    } catch (err) {
      console.error('Failed to save API key:', err);
    }
  };

  const handleSetDefault = async (modelId: string) => {
    setSelectedModel(modelId);
    try {
      const configStr = await invoke<string>('read_config');
      const config = configStr ? JSON.parse(configStr) : {};
      
      if (!config.agents) config.agents = {};
      if (!config.agents.defaults) config.agents.defaults = {};
      if (!config.agents.defaults.model) config.agents.defaults.model = {};
      
      config.agents.defaults.model.primary = modelId;
      await invoke('write_config', { content: JSON.stringify(config, null, 2) });
      await refreshConfig();
    } catch (err) {
      console.error('Failed to set default model:', err);
    }
  };

  const handleTestConnection = async (provider: ModelProvider) => {
    let modelToTest = provider.models[0]?.id;
    
    // Use the prefix-stripped ID for the backend
    if (provider.is_custom) {
      const customId = customModelIds[provider.id];
      if (customId) {
        modelToTest = customId;
      } else {
        modelToTest = provider.models[0]?.id.split('/').pop() || '';
      }
    } else {
      modelToTest = modelToTest?.split('/').pop() || '';
    }

    if (!modelToTest) {
      console.warn('No model found for testing');
      return;
    }

    console.log('Testing connection for provider:', provider.id);
    console.log('Model to test:', modelToTest);
    console.log('Overrides:', { 
      key: apiKeys[provider.id], 
      url: baseUrls[provider.id] 
    });

    setTestingModel(provider.id);
    setTestResult(prev => ({ ...prev, [provider.id]: null }));

    try {
      console.log('Invoking test_model_connection...');
      const success = await invoke<boolean>('test_model_connection', {
        providerId: provider.id,
        model: modelToTest,
        apiKeyOverride: apiKeys[provider.id] || null,
        baseUrlOverride: baseUrls[provider.id] || null
      });
      setTestResult(prev => ({ ...prev, [provider.id]: success ? 'success' : 'error' }));
    } catch (err) {
      console.error('Test connection failed:', err);
      setTestResult(prev => ({ ...prev, [provider.id]: 'error' }));
    } finally {
      setTestingModel(null);
    }
  };

  const handleAddChannel = async () => {
    if (!newChannelId || !newChannelName) return;
    
    const id = newChannelId.toLowerCase().replace(/[^a-z0-9]/g, '-');
    
    try {
      const configStr = await invoke<string>('read_config');
      const config = configStr ? JSON.parse(configStr) : {};
      if (!config.models) config.models = {};
      if (!config.models.providers) config.models.providers = {};
      
      config.models.providers[id] = {
        name: newChannelName,
        api: "openai-completions",
        baseUrl: newBaseUrl,
        apiKey: newApiKey,
        models: [
          { 
            id: newModelId || "default", 
            name: newModelId || "Default Model" 
          }
        ]
      };
      
      await invoke('write_config', { content: JSON.stringify(config, null, 2) });
      setShowAddChannel(false);
      setNewChannelId('');
      setNewChannelName('');
      setNewBaseUrl('');
      setNewApiKey('');
      setNewModelId('');
      await loadProviders();
      setExpandedProvider(id);
    } catch (err) {
      console.error('Failed to add channel:', err);
    }
  };

  const handleDeleteChannel = async (id: string) => {
    if (!window.confirm(t('common.confirm'))) return;
    
    try {
      const configStr = await invoke<string>('read_config');
      const config = configStr ? JSON.parse(configStr) : {};
      if (config.models?.providers) {
        delete config.models.providers[id];
        await invoke('write_config', { content: JSON.stringify(config, null, 2) });
        await loadProviders();
      }
    } catch (err) {
      console.error('Failed to delete channel:', err);
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1>{t('models.title')}</h1>
          <p>{t('models.subtitle')}</p>
        </div>
        <button 
          className="btn btn-primary" 
          onClick={() => setShowAddChannel(true)}
          style={{ marginBottom: '8px' }}
        >
          <Plus size={18} />
          {t('models.addChannel')}
        </button>
      </div>

      <div className="card-grid">
        {providers.map(provider => {
          const isDefaultProvider = selectedModel?.startsWith(provider.id + '/');
          return (
          <div
            key={provider.id}
            className={`provider-card ${expandedProvider === provider.id ? 'selected' : ''}`}
            onClick={() => setExpandedProvider(
              expandedProvider === provider.id ? null : provider.id
            )}
            style={isDefaultProvider ? {
              background: 'var(--color-selected-bg)',
              borderColor: 'var(--color-selected-border)',
              borderWidth: '2px',
            } : undefined}
          >
            <div className="provider-card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
                <div className={`provider-icon ${provider.id}`}>
                  {provider.name.charAt(0)}
                </div>
                <div>
                  <div style={{ fontWeight: 600 }}>{provider.name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {(() => {
                      const isActive = selectedModel?.startsWith(provider.id + '/');
                      
                      if (isActive) {
                        const modelName = provider.is_custom 
                          ? (selectedModel?.split('/').pop() || '')
                          : (provider.models.find(m => m.id === selectedModel)?.name || selectedModel?.split('/').pop());
                        
                        return (
                          <span style={{ color: 'var(--color-success)', fontWeight: 600 }}>
                            {modelName}
                          </span>
                        );
                      }
                      return t('models.modelCount', { count: provider.models.length });
                    })()}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className={`badge ${provider.configured ? 'badge-success' : 'badge-warning'}`}>
                  <span className="badge-dot" />
                  {provider.configured ? t('models.configured') : t('models.notConfigured')}
                </span>
                
                {provider.is_custom && provider.id !== 'custom' && (
                  <button 
                    className="btn btn-icon btn-ghost btn-sm"
                    style={{ color: 'var(--color-danger)' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteChannel(provider.id);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>

            {expandedProvider === provider.id && (
              <div onClick={e => e.stopPropagation()} style={{ marginTop: '16px' }}>
                <div className="divider" />

                {/* Base URL Input for Custom Providers */}
                {(provider.is_custom || provider.base_url !== undefined) && (
                  <div className="input-group" style={{ marginBottom: '16px' }}>
                    <label>{t('models.baseUrl')}</label>
                    <div className="input-with-action">
                      <input
                        className="input"
                        type="text"
                        placeholder="https://api.openai.com/v1"
                        value={baseUrls[provider.id] || ''}
                        onChange={e => setBaseUrls(b => ({ ...b, [provider.id]: e.target.value }))}
                      />
                    </div>
                  </div>
                )}

                {/* API Key Input */}
                <div className="input-group" style={{ marginBottom: '16px' }}>
                  <label>{t('models.apiKey')}</label>
                  <div className="input-with-action">
                    <input
                      className="input"
                      type={keyVisibility[provider.id] ? 'text' : 'password'}
                      placeholder={t('models.enterApiKey')}
                      value={apiKeys[provider.id] || ''}
                      onChange={e => setApiKeys(k => ({ ...k, [provider.id]: e.target.value }))}
                    />
                    <button
                      className="btn btn-icon btn-secondary"
                      onClick={() => toggleVisibility(provider.id)}
                    >
                      {keyVisibility[provider.id] ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => handleSaveKey(provider)}
                    >
                      <Save size={14} />
                    </button>
                  </div>
                </div>

                {/* Connection Controls */}
                <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={!provider.configured || testingModel === provider.id || (provider.is_custom && !customModelIds[provider.id])}
                    onClick={() => handleTestConnection(provider)}
                  >
                    {testingModel === provider.id ? t('models.testing') : t('models.testConnection')}
                  </button>
                  {testResult[provider.id] === 'success' && (
                    <span style={{ color: 'var(--color-success)', fontSize: '13px', display: 'flex', alignItems: 'center' }}>
                      {t('models.connectionSuccess')}
                    </span>
                  )}
                  {testResult[provider.id] === 'error' && (
                    <span style={{ color: 'var(--color-danger)', fontSize: '13px', display: 'flex', alignItems: 'center' }}>
                      {t('models.connectionFailed')}
                    </span>
                  )}
                </div>

                {/* Model list */}
                <div className="input-group">
                  <label>{t('models.selectModel')}</label>
                  {provider.is_custom ? (
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        className="input"
                        placeholder={t('models.customModelPlaceholder', { defaultValue: 'e.g. gpt-4o' })}
                        value={customModelIds[provider.id] || ''}
                        onChange={e => setCustomModelIds(m => ({ ...m, [provider.id]: e.target.value }))}
                        style={{ 
                          flex: 1, 
                          minWidth: '120px',
                          background: selectedModel?.startsWith(provider.id + '/') 
                            ? 'var(--color-selected-bg)' 
                            : undefined,
                          borderColor: selectedModel?.startsWith(provider.id + '/') 
                            ? 'var(--color-selected-border)' 
                            : undefined,
                        }}
                      />
                      {selectedModel?.startsWith(provider.id + '/') && (
                        <span style={{ 
                          fontSize: '12px', 
                          color: 'var(--color-success)', 
                          fontWeight: 500,
                          background: 'var(--color-success-bg)',
                          padding: '4px 8px',
                          borderRadius: 'var(--radius-sm)',
                        }}>
                          {t('models.defaultModel')}
                        </span>
                      )}
                      <button
                        className={`btn ${selectedModel === `${provider.id}/${customModelIds[provider.id]}` ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => handleSetDefault(`${provider.id}/${customModelIds[provider.id]}`)}
                        disabled={!customModelIds[provider.id]}
                        style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        {selectedModel === `${provider.id}/${customModelIds[provider.id]}` && <Star size={14} fill="currentColor" />}
                        {selectedModel === `${provider.id}/${customModelIds[provider.id]}` ? t('models.defaultModel') : t('models.setAsDefault')}
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {provider.models.map(model => {
                        const isSelected = selectedModel === model.id;
                        return (
                        <div
                          key={model.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 14px',
                            background: isSelected
                              ? 'var(--color-selected-bg)'
                              : 'var(--bg-elevated)',
                            border: isSelected
                              ? '2px solid var(--color-selected-border)'
                              : '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-sm)',
                            cursor: 'pointer',
                            transition: 'all var(--transition-fast)',
                          }}
                          onClick={() => handleSetDefault(model.id)}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '13px' }}>{model.name}</div>
                            {model.description && (
                              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                {model.description}
                              </div>
                            )}
                          </div>
                          {isSelected && (
                            <Star size={16} style={{ color: 'var(--color-success)' }} fill="var(--color-success)" />
                          )}
                        </div>
                      )})}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          );
        })}
      </div>

      {/* Add Channel Modal Overlay */}
      {showAddChannel && (
        <div className="modal-overlay" onClick={() => setShowAddChannel(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{t('models.addChannel')}</h3>
              <button className="btn btn-icon btn-ghost" onClick={() => setShowAddChannel(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="input-group" style={{ marginBottom: '12px' }}>
                <label>{t('models.channelId')}</label>
                <input 
                  className="input" 
                  value={newChannelId} 
                  onChange={e => setNewChannelId(e.target.value)}
                  placeholder="deepseek"
                />
              </div>
              <div className="input-group" style={{ marginBottom: '12px' }}>
                <label>{t('models.channelName')}</label>
                <input 
                  className="input" 
                  value={newChannelName} 
                  onChange={e => setNewChannelName(e.target.value)}
                  placeholder="DeepSeek API"
                />
              </div>
              <div className="input-group" style={{ marginBottom: '12px' }}>
                <label>{t('models.baseUrl')}</label>
                <input 
                  className="input" 
                  value={newBaseUrl} 
                  onChange={e => setNewBaseUrl(e.target.value)}
                  placeholder="https://api.deepseek.com/v1"
                />
              </div>
              <div className="input-group" style={{ marginBottom: '12px' }}>
                <label>{t('models.apiKey')}</label>
                <div className="input-with-action">
                  <input 
                    className="input" 
                    type={keyVisibility['new-channel'] ? 'text' : 'password'}
                    value={newApiKey} 
                    onChange={e => setNewApiKey(e.target.value)}
                    placeholder="sk-..."
                  />
                  <button
                    className="btn btn-icon btn-secondary"
                    onClick={() => setKeyVisibility(v => ({ ...v, 'new-channel': !v['new-channel'] }))}
                  >
                    {keyVisibility['new-channel'] ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div className="input-group">
                <label>{t('models.selectModel')}</label>
                <input 
                  className="input" 
                  value={newModelId} 
                  onChange={e => setNewModelId(e.target.value)}
                  placeholder="deepseek-chat"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowAddChannel(false)}>
                {t('common.cancel')}
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleAddChannel}
                disabled={!newChannelId || !newChannelName}
              >
                {t('common.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

