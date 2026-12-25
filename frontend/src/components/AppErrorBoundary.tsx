import React from 'react';
import { loadInitialLocalePref, resolveLocale, translate } from '../shared/i18n';

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || '',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('[Prism Studio] ErrorBoundary caught:', error);
  }

  private handleReload = () => {
    window.location.hash = '';
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    const loc = resolveLocale(loadInitialLocalePref());
    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '14px',
          padding: '24px',
          background: '#0b0e14',
          color: '#e6edf3',
          fontFamily: '"Inter", system-ui, sans-serif',
          textAlign: 'center',
        }}
      >
        <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>
          {translate(loc, 'err.title')}
        </h1>
        <p style={{ maxWidth: '460px', fontSize: '13px', opacity: 0.78, margin: 0 }}>
          {this.state.message || translate(loc, 'err.fallback')}
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          style={{
            marginTop: '6px',
            padding: '8px 16px',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.16)',
            background: '#1e293b',
            color: '#f8fafc',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {translate(loc, 'err.reload')}
        </button>
      </div>
    );
  }
}
