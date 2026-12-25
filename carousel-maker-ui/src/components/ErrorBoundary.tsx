import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unable to render slides.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Slide preview render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            padding: '24px',
            borderRadius: '12px',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            color: '#fecaca',
            maxWidth: '640px',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.9rem',
            lineHeight: 1.5,
          }}
        >
          <strong style={{ display: 'block', marginBottom: '8px', color: '#f87171' }}>
            Preview Render Error
          </strong>
          {this.state.message}
          <div style={{ marginTop: '8px', opacity: 0.85 }}>
            Check your JSON fields in the editor panel and try again.
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
