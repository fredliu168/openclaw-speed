import { useTranslation } from 'react-i18next';
import { ExternalLink, Github } from 'lucide-react';

export function AboutPage() {
  const { t } = useTranslation();

  return (
    <div className="animate-fade-in" style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <div className="page-header">
        <h1>{t('nav.about')}</h1>
      </div>

      <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
        <div style={{ 
          width: '80px', 
          height: '80px', 
          background: 'var(--primary)', 
          borderRadius: 'var(--radius-xl)', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          margin: '0 auto 20px',
          boxShadow: '0 8px 16px var(--primary-shadow)'
        }}>
          <img src="/openclaw.png" alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 'var(--radius-lg)' }} />
        </div>
        
        <h2 style={{ fontSize: '24px', marginBottom: '8px' }}>SPEED CLAW</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>v2026.3.9</p>

        <div style={{ maxWidth: '400px', margin: '0 auto' }}>
          <div className="card" style={{ 
            background: 'var(--bg-app)', 
            border: '1px dashed var(--border-subtle)',
            padding: '24px'
          }}>
            <p style={{ fontWeight: 600, marginBottom: '16px', color: 'var(--text-primary)' }}>
              {t('about.followPrompt')}
            </p>
            <div style={{ 
              background: '#fff', 
              padding: '12px', 
              borderRadius: 'var(--radius-md)', 
              display: 'inline-block',
              boxShadow: 'var(--shadow-md)'
            }}>
              <img 
                src="/qcode.png" 
                alt="QR Code" 
                style={{ width: '200px', height: '200px', display: 'block' }} 
              />
            </div>
          </div>
        </div>

        <div style={{ marginTop: '40px', display: 'flex', justifyContent: 'center', gap: '24px' }}>
          <a href="https://github.com/openclaw/openclaw" target="_blank" rel="noreferrer" className="btn btn-secondary">
            <Github size={18} />
            GitHub
          </a>
          <a href="https://docs.openclaw.ai" target="_blank" rel="noreferrer" className="btn btn-secondary">
            <ExternalLink size={18} />
            {t('about.docs')}
          </a>
        </div>
      </div>

      <div style={{ marginTop: '24px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '12px' }}>
        <p>© 2026 SPEED CLAW Team. Released under the MIT License.</p>
      </div>
    </div>
  );
}
