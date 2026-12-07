import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode; onError?: () => void };

/**
 * Safety net around every piece of media UI. If anything inside ever throws while rendering (a native video view, an
 * unexpected state), the media UI disappears and the game carries on untouched - an error here must never take the
 * board down with it.
 */
export class MediaBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (__DEV__) console.warn('[media] UI error contained:', error);
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
