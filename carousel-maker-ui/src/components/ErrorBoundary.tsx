import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: unknown;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  prevResetKey: unknown;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '', prevResetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, message: error.message || 'Unable to render slides.' };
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
    console.error('Slide preview render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="error-boundary-box">
          <strong className="error-boundary-title">Preview Render Error</strong>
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
