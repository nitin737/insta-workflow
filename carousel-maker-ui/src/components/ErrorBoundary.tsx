import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, Text } from '@mantine/core';
import { AlertTriangle } from 'lucide-react';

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
        <Alert
          color="red"
          variant="light"
          icon={<AlertTriangle size={16} aria-hidden="true" />}
          title={this.props.title ?? 'Preview Render Error'}
          role="alert"
        >
          <Text size="sm">{this.state.message}</Text>
          <Text size="xs" c="dimmed" mt={6}>
            {this.props.description ?? 'Check your JSON fields in the editor panel and try again.'}
          </Text>
        </Alert>
      );
    }

    return this.props.children;
  }
}
