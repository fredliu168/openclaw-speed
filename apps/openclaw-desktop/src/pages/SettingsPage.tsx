import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import { Globe, Palette, Info, RotateCw, Check } from 'lucide-react';
import { useState } from 'react';

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { language, setLanguage } = useAppStore();

  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [showLatest, setShowLatest] = useState(false);

  const handleLangChange = (lang: string) => {
    setLanguage(lang);
    i18n.changeLanguage(lang);
  };

  const handleCheckUpdate = () => {
    setIsCheckingUpdate(true);
    setShowLatest(false);
    
    // Simulate update check
    setTimeout(() => {
      setIsCheckingUpdate(false);
      setShowLatest(true);
      // Reset latest status after a few seconds
      setTimeout(() => setShowLatest(false), 3000);
    }, 1500);
  };

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1>{t('settings.title')}</h1>
      </div>

      {/* Language */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-header">
          <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Globe size={18} />
            {t('settings.language')}
          </h3>
        </div>
        <select
          className="select"
          value={language}
          onChange={e => handleLangChange(e.target.value)}
        >
          <option value="zh">简体中文</option>
          <option value="en">English</option>
        </select>
      </div>

      {/* Theme */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-header">
          <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Palette size={18} />
            {t('settings.theme')}
          </h3>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
          {t('settings.themeDescription', { defaultValue: 'Use the theme switcher in the top right corner to change the app appearance.' })}
        </p>
      </div>

      {/* About */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Info size={18} />
            {t('settings.about')}
          </h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', color: 'var(--text-secondary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t('settings.version')}</span>
            <span>v2026.3.9</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>SPEED CLAW</span>
            <span>MIT License</span>
          </div>
          <button 
            className="btn btn-secondary" 
            style={{ marginTop: '8px' }}
            onClick={handleCheckUpdate}
            disabled={isCheckingUpdate}
          >
            {isCheckingUpdate ? (
              <>
                <RotateCw size={14} className="animate-spin" />
                {t('common.loading')}
              </>
            ) : showLatest ? (
              <>
                <Check size={14} color="var(--color-success)" />
                {t('about.latestVersion', { defaultValue: 'Current version is up to date' })}
              </>
            ) : (
              t('settings.checkUpdate')
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
