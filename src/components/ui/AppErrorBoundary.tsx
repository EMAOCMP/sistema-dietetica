import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logError } from '../../lib/errorLogging';
import { ErrorFallback } from './ErrorFallback';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Atrapa errores de render, los registra en Supabase y muestra una salida. */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    void logError(error, {
      source: 'render',
      context: { componentStack: info.componentStack?.slice(0, 4000) ?? null },
    });
  }

  render() {
    if (this.state.hasError) return <ErrorFallback />;
    return this.props.children;
  }
}
