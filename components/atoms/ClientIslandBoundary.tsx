'use client';

import React, { Component } from 'react';

interface ClientIslandBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ClientIslandBoundaryState {
  hasError: boolean;
}

/**
 * Non-destructive client island error boundary.
 * Isolates optional interactive enhancements (charts, diagrams, toolbars, PWA sheets)
 * so a client runtime or browser-API error NEVER wipes out SSR-rendered curriculum HTML.
 */
export class ClientIslandBoundary extends Component<
  ClientIslandBoundaryProps,
  ClientIslandBoundaryState
> {
  constructor(props: ClientIslandBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ClientIslandBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('Client island degraded gracefully:', error);
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}
