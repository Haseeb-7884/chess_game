// The live connection for chat: a Supabase Realtime "broadcast" channel per game. Nothing is written to any table -
// a message goes from one phone to the other and nowhere else.
//
// First we join a PRIVATE channel (`chat:<gameId>`): the server checks the policy in supabase/schema_social_v7.sql and
// only the two players of that game may join, so typed messages are possible. If the server refuses (the SQL has not
// been run yet, or the policy is missing) we fall back ONCE to a public channel of the same name: reactions and preset
// phrases still work, but `secure` is reported false and the session never sends or accepts typed text on it.
import type { ChatEvent } from './protocol';
import type { ChatTransport, ChatTransportHandlers } from './session';

type ChannelLike = {
  on(type: 'broadcast', filter: { event: string }, cb: (msg: { event?: string; payload?: unknown }) => void): ChannelLike;
  subscribe(cb: (status: string, err?: unknown) => void): ChannelLike;
  send(msg: { type: 'broadcast'; event: string; payload: unknown }): Promise<string>;
};

/** The small part of the Supabase client that chat uses (so tests can pass a fake). */
export type ClientLike = {
  channel(name: string, opts?: { config?: Record<string, unknown> }): ChannelLike;
  removeChannel(channel: ChannelLike): unknown;
};

const EVENTS: readonly ChatEvent[] = ['rx', 'tx', 'hi'];

export function createSupabaseChatTransport(client: ClientLike, gameId: string): ChatTransport {
  let handlers: ChatTransportHandlers | null = null;
  let channel: ChannelLike | null = null;
  let secure = true;
  let everReady = false;
  let closed = false;
  let ready = false;

  const attach = (isPrivate: boolean) => {
    secure = isPrivate;
    const config: Record<string, unknown> = { broadcast: { self: false, ack: true } };
    if (isPrivate) config.private = true;
    const ch = client.channel(`chat:${gameId}`, { config });
    channel = ch;
    for (const event of EVENTS) {
      ch.on('broadcast', { event }, (msg) => {
        if (closed || channel !== ch) return;
        handlers?.onEvent(event, msg?.payload);
      });
    }
    ch.subscribe((status) => {
      if (closed || channel !== ch) return;
      if (status === 'SUBSCRIBED') {
        everReady = true;
        ready = true;
        handlers?.onStatus('ready', secure);
        return;
      }
      ready = false;
      if (status === 'CHANNEL_ERROR' && isPrivate && !everReady) {
        // The server said no to the private channel: use the public one instead, once.
        try {
          client.removeChannel(ch);
        } catch {
          // Already gone.
        }
        attach(false);
        return;
      }
      handlers?.onStatus(everReady ? 'down' : 'connecting', secure);
    });
  };

  return {
    open(h) {
      handlers = h;
      h.onStatus('connecting', true);
      attach(true);
    },
    async send(event, payload) {
      const ch = channel;
      if (!ch || closed || !ready) return false;
      try {
        return (await ch.send({ type: 'broadcast', event, payload })) === 'ok';
      } catch {
        return false;
      }
    },
    close() {
      closed = true;
      ready = false;
      handlers = null;
      const ch = channel;
      channel = null;
      if (ch) {
        try {
          client.removeChannel(ch);
        } catch {
          // Already gone.
        }
      }
    },
  };
}
