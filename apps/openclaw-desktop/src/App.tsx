import { useAppStore } from './stores/appStore';
import { useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { SetupWizard } from './pages/SetupWizard';
import { Dashboard } from './pages/Dashboard';
import { ModelsPage } from './pages/ModelsPage';
import { ChannelsPage } from './pages/ChannelsPage';
import { GatewayPage } from './pages/GatewayPage';
import { SettingsPage } from './pages/SettingsPage';
import { WebChatPage } from './pages/WebChatPage';
import { AboutPage } from './pages/AboutPage';

function App() {
  const { currentPage, setupCompleted, refreshConfig } = useAppStore();

  useEffect(() => {
    refreshConfig();
  }, [refreshConfig]);

  // Show setup wizard if not completed
  if (currentPage === 'setup' && !setupCompleted) {
    return <SetupWizard />;
  }

  // Main layout with sidebar
  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard />;
      case 'models':
        return <ModelsPage />;
      case 'channels':
        return <ChannelsPage />;
      case 'gateway':
        return <GatewayPage />;
      case 'webchat':
        return <WebChatPage />;
      case 'settings':
        return <SettingsPage />;
      case 'about':
        return <AboutPage />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content">
        {renderPage()}
      </main>
    </div>
  );
}

export default App;
