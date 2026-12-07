import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode; onError?: () => void };

/**
 * Safety net around every piece of chat UI. If anything inside ever throws while rendering, the chat UI disappears
 * and the game carries on untouched - an error here must never take the board down with it.
 */
export class ChatBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (__DEV__) console.warn('[chat] UI error contained:', error);
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
