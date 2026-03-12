import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import type { Page } from '../types';
import {
  LayoutDashboard,
  MessageSquare,
  Bot,
  Radio,
  Server,
  Settings,
  Globe,
  Info,
} from 'lucide-react';
import { ThemeSwitcher } from './ThemeSwitcher';

const navItems: { page: Page; icon: typeof LayoutDashboard; key: string }[] = [
  { page: 'dashboard', icon: LayoutDashboard, key: 'nav.dashboard' },
  { page: 'webchat', icon: MessageSquare, key: 'nav.webchat' },
  { page: 'models', icon: Bot, key: 'nav.models' },
  { page: 'channels', icon: Radio, key: 'nav.channels' },
  { page: 'gateway', icon: Server, key: 'nav.gateway' },
  { page: 'about', icon: Info, key: 'nav.about' },
];

export function Sidebar() {
  const { t, i18n } = useTranslation();
  const { currentPage, setCurrentPage, language, setLanguage, setWebChatTab } = useAppStore();

  const toggleLang = () => {
    const next = language === 'zh' ? 'en' : 'zh';
    setLanguage(next);
    i18n.changeLanguage(next);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon">
          <img src="/openclaw.png" alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 'var(--radius-sm)' }} />
        </div>
        <div>
          <div className="brand-text">OpenClaw SPEED</div>
          <div className="brand-version">v2026.3.9</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navItems.map(({ page, icon: Icon, key }) => (
          <button
            key={page}
            className={`nav-item ${currentPage === page ? 'active' : ''}`}
            onClick={() => {
              if (page === 'webchat') setWebChatTab('chat');
              setCurrentPage(page);
            }}
          >
            <Icon className="nav-icon" size={18} />
            <span>{t(key)}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div style={{ padding: '4px 0', marginBottom: '8px' }}>
          <ThemeSwitcher />
        </div>
        <button className="nav-item" onClick={toggleLang}>
          <Globe className="nav-icon" size={18} />
          <span>{language === 'zh' ? 'English' : '中文'}</span>
        </button>
        <button
          className={`nav-item ${currentPage === 'settings' ? 'active' : ''}`}
          onClick={() => setCurrentPage('settings')}
        >
          <Settings className="nav-icon" size={18} />
          <span>{t('nav.settings')}</span>
        </button>
      </div>
    </aside>
  );
}
