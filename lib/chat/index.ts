// The only entry point the rest of the app uses for chat. Importing this does no I/O.
import { isSupabaseConfigured, supabase } from '../supabase';
import { maskProfanity } from './filter';
import { ChatSession } from './session';
import { createSupabaseChatTransport, type ClientLike } from './supabaseTransport';

export const chatEnabled = isSupabaseConfigured;

export function createChatSession(): ChatSession {
  return new ChatSession({
    createTransport: (gameId) => (chatEnabled ? createSupabaseChatTransport(supabase as unknown as ClientLike, gameId) : null),
    filter: maskProfanity,
  });
}

export { EMOJIS, PHRASES } from './catalog';
export type { ChatEffect, ChatMessage, ChatState, SendResult } from './session';
export { ChatSession } from './session';
