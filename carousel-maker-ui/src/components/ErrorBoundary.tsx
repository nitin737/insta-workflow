import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: unknown;
  title?: string;
  description?: string;
  fallback?: (info: { message: string; reset: () => void }) => ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  prevResetKey: unknown;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '', prevResetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, message: error.message || 'Unable to render this view.' };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.prevResetKey) {
      return { hasError: false, message: '', prevResetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render error:', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback({
          message: this.state.message,
          reset: this.handleReset,
        });
      }
      return (
        <div role="alert" className="error-boundary-box">
          <strong className="error-boundary-title">
            {this.props.title ?? 'Preview Render Error'}
          </strong>
          {this.state.message}
          <div style={{ marginTop: '8px', opacity: 0.85 }}>
            {this.props.description ?? 'Check your JSON fields in the editor panel and try again.'}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
