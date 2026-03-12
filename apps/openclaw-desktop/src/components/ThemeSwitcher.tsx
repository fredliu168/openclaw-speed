import { useTranslation } from 'react-i18next';
import { useAppStore } from '../stores/appStore';
import { Sun, Moon, Monitor } from 'lucide-react';

export function ThemeSwitcher() {
  const { theme, setTheme } = useAppStore();
  const { t } = useTranslation();

  const themes = [
    { id: 'light', icon: Sun, label: t('settings.themeLight') },
    { id: 'dark', icon: Moon, label: t('settings.themeDark') },
    { id: 'system', icon: Monitor, label: t('settings.themeSystem') },
  ] as const;

  return (
    <div className="theme-switcher">
      {themes.map(({ id, icon: Icon, label }) => (
        <button
          key={id}
          className={`theme-btn ${theme === id ? 'active' : ''}`}
          onClick={() => setTheme(id)}
          title={label}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
