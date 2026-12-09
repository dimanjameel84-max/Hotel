import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { getSavedLanguage, TRANSLATIONS, translateBackendMessage } from '../lib/i18n';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    const lang = getSavedLanguage();
    const t = TRANSLATIONS[lang];
    let message = t.errorBoundaryTitle;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType) {
        message = t.errorBoundaryDbError;
      }
    } catch {
      if (error.message) message = translateBackendMessage(error.message, lang);
    }
    return { hasError: true, message };
  }

  render() {
    if (this.state.hasError) {
      const lang = getSavedLanguage();
      const t = TRANSLATIONS[lang];
      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--app-bg)] text-[var(--theme-text-main)]">
          <div className="card-custom max-w-md w-full p-6 text-center space-y-4">
            <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" />
            <h3 className="text-lg font-extrabold text-rose-600">{t.errorBoundaryHeader}</h3>
            <p className="text-sm text-[var(--theme-text-muted)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-grad-primary px-5 py-2.5 text-xs font-bold"
            >
              {t.reloadApp}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
