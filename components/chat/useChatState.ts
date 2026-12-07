import { useSyncExternalStore } from 'react';
import type { ChatSession, ChatState } from '../../lib/chat/session';

/** Subscribes a component to one chat session. Only components that call this re-render on chat changes. */
export function useChatState(session: ChatSession): ChatState {
  return useSyncExternalStore(session.subscribe, session.getState, session.getState);
}
