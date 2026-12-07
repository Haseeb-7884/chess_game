// ChatSession: quick reactions, preset phrases and (opt-in) typed messages between the two players of one game.
//
// Rules this file exists to enforce:
//  1. NOTHING here can block or throw into the game. Public methods never reject or throw, a failing transport only
//     means "fewer features", and the board / clocks / moves never look at this state.
//  2. Reactions-only by default. Typed messages work only when BOTH players have switched them on (we learn the other
//     player's choice from a small "hi" handshake) and only on a private channel the server limits to the two players.
//  3. Everything received is untrusted: checked against the fixed catalog, cleaned, length limited, rate limited,
//     profanity-masked, and dropped when the sender is muted.
//  4. No message is ever stored on a server: it goes straight to the other player's screen.
//
// Pure TypeScript with injected dependencies, so it is unit-tested in Node with a fake transport (tools/chat).
import { emojiOf, phraseOf } from './catalog';
import { buildHello, buildReaction, buildText, cleanText, parseIncoming, SlidingLimiter, type ChatEvent } from './protocol';

export type ChatTransportStatus = 'connecting' | 'ready' | 'down';

export type ChatTransportHandlers = {
  onEvent(event: string, payload: unknown): void;
  /** `secure` is true on the private channel (only the two players can join) and false on the public fallback. */
  onStatus(status: ChatTransportStatus, secure: boolean): void;
};

export interface ChatTransport {
  open(handlers: ChatTransportHandlers): void;
  /** Resolves true when the message left this device and was accepted by the server; never rejects. */
  send(event: ChatEvent, payload: object): Promise<boolean>;
  close(): void;
}

export type ChatClock = { now(): number };

export type ChatDeps = {
  /** Returns a transport, or null when this build has no backend. */
  createTransport: (gameId: string) => ChatTransport | null;
  /** Hides swear words in received text. Defaults to "leave as is". */
  filter?: (text: string) => string;
  clock?: ChatClock;
};

export type MessageKind = 'emoji' | 'phrase' | 'text';

export type ChatMessage = {
  id: number;
  from: 'self' | 'peer';
  kind: MessageKind;
  /** The emoji itself for 'emoji', the sentence for 'phrase' and 'text'. */
  text: string;
  at: number;
  failed?: boolean;
};

/** Something to animate on screen right now (a floating emoji or a speech bubble), already cleaned. */
export type ChatEffect = { key: number; from: 'self' | 'peer'; kind: MessageKind; text: string };

export type ChatState = {
  /** The live channel is joined: reactions can be sent and received. */
  ready: boolean;
  /** Private channel in use: typed messages are possible. False on the reactions-only public fallback. */
  secure: boolean;
  typedSelf: boolean;
  typedPeer: boolean;
  muted: boolean;
  filterOn: boolean;
  messages: ChatMessage[];
  /** Typed messages from the other player received while the chat panel was closed. */
  unread: number;
};

export type SendResult = 'ok' | 'offline' | 'slow_down' | 'typed_off' | 'peer_typed_off' | 'unavailable' | 'muted' | 'empty';

export type StartOptions = { typed: boolean; muted: boolean; filter: boolean };

export const CHAT_LIMITS = {
  maxMessages: 100,
  sendTimeoutMs: 4000,
  /** Outgoing: at most 6 reactions per 10 s, and not faster than one every 0.7 s. */
  outReaction: { max: 6, windowMs: 10_000, gapMs: 700 },
  /** Outgoing typed messages: 6 per 15 s, one every 0.6 s. */
  outText: { max: 6, windowMs: 15_000, gapMs: 600 },
  /** Incoming limits are a little looser than outgoing (network jitter bunches messages up) but still stop a flood. */
  inReaction: { max: 10, windowMs: 10_000, gapMs: 250 },
  inText: { max: 8, windowMs: 15_000, gapMs: 300 },
} as const;

export function initialChatState(): ChatState {
  return { ready: false, secure: false, typedSelf: false, typedPeer: false, muted: false, filterOn: true, messages: [], unread: 0 };
}

const realClock: ChatClock = { now: () => Date.now() };

export class ChatSession {
  private state: ChatState = initialChatState();
  private listeners = new Set<() => void>();
  private effectListeners = new Set<(e: ChatEffect) => void>();
  private transport: ChatTransport | null = null;
  private gameId: string | null = null;
  private seq = 0;
  private panelOpen = false;
  private outReaction = new SlidingLimiter(CHAT_LIMITS.outReaction.max, CHAT_LIMITS.outReaction.windowMs, CHAT_LIMITS.outReaction.gapMs);
  private outText = new SlidingLimiter(CHAT_LIMITS.outText.max, CHAT_LIMITS.outText.windowMs, CHAT_LIMITS.outText.gapMs);
  private inReaction = new SlidingLimiter(CHAT_LIMITS.inReaction.max, CHAT_LIMITS.inReaction.windowMs, CHAT_LIMITS.inReaction.gapMs);
  private inText = new SlidingLimiter(CHAT_LIMITS.inText.max, CHAT_LIMITS.inText.windowMs, CHAT_LIMITS.inText.gapMs);

  constructor(private deps: ChatDeps) {}

  // ---- store (useSyncExternalStore) -------------------------------------------------------------------------------
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getState = (): ChatState => this.state;

  /** Called for every reaction / bubble to animate (own and the other player's). Returns the unsubscribe function. */
  onEffect = (fn: (e: ChatEffect) => void): (() => void) => {
    this.effectListeners.add(fn);
    return () => {
      this.effectListeners.delete(fn);
    };
  };

  private set(patch: Partial<ChatState>) {
    this.state = { ...this.state, ...patch };
    for (const l of [...this.listeners]) {
      try {
        l();
      } catch {
        // A broken listener must not stop the others or reach the game.
      }
    }
  }

  private effect(from: 'self' | 'peer', kind: MessageKind, text: string) {
    const e: ChatEffect = { key: ++this.seq, from, kind, text };
    for (const l of [...this.effectListeners]) {
      try {
        l(e);
      } catch {
        // see set()
      }
    }
  }

  private now() {
    return (this.deps.clock ?? realClock).now();
  }

  private push(m: Omit<ChatMessage, 'id' | 'at'>): ChatMessage {
    const msg: ChatMessage = { ...m, id: ++this.seq, at: this.now() };
    const messages = [...this.state.messages, msg];
    if (messages.length > CHAT_LIMITS.maxMessages) messages.splice(0, messages.length - CHAT_LIMITS.maxMessages);
    this.set({ messages });
    return msg;
  }

  // ---- lifecycle --------------------------------------------------------------------------------------------------
  /** Joins the game's chat channel. Calling it again for the same game is a no-op. */
  start(gameId: string, o: StartOptions): void {
    if (this.gameId === gameId && this.transport) return;
    this.stop();
    this.gameId = gameId;
    this.outReaction = new SlidingLimiter(CHAT_LIMITS.outReaction.max, CHAT_LIMITS.outReaction.windowMs, CHAT_LIMITS.outReaction.gapMs);
    this.outText = new SlidingLimiter(CHAT_LIMITS.outText.max, CHAT_LIMITS.outText.windowMs, CHAT_LIMITS.outText.gapMs);
    this.inReaction = new SlidingLimiter(CHAT_LIMITS.inReaction.max, CHAT_LIMITS.inReaction.windowMs, CHAT_LIMITS.inReaction.gapMs);
    this.inText = new SlidingLimiter(CHAT_LIMITS.inText.max, CHAT_LIMITS.inText.windowMs, CHAT_LIMITS.inText.gapMs);
    this.set({ ...initialChatState(), typedSelf: o.typed, muted: o.muted, filterOn: o.filter });
    let transport: ChatTransport | null = null;
    try {
      transport = this.deps.createTransport(gameId);
    } catch {
      transport = null;
    }
    if (!transport) return; // no backend in this build: stays "not ready", every send says offline
    this.transport = transport;
    const mine = transport;
    try {
      mine.open({
        onEvent: (event, payload) => {
          if (this.transport === mine) this.receive(event, payload);
        },
        onStatus: (status, secure) => {
          if (this.transport !== mine) return;
          this.status(status, secure);
        },
      });
    } catch {
      // The transport could not even open: same as no backend.
    }
  }

  stop(): void {
    const t = this.transport;
    this.transport = null;
    this.gameId = null;
    this.panelOpen = false;
    if (t) {
      try {
        t.close();
      } catch {
        // Already gone.
      }
    }
    this.state = initialChatState();
    for (const l of [...this.listeners]) {
      try {
        l();
      } catch {
        // see set()
      }
    }
  }

  private status(status: ChatTransportStatus, secure: boolean) {
    if (status === 'ready') {
      const wasReady = this.state.ready;
      this.set({ ready: true, secure });
      if (!wasReady) this.sayHello(false);
    } else {
      // Down or reconnecting: the other player's choice is unknown until the handshake runs again.
      this.set({ ready: false, secure: status === 'connecting' ? this.state.secure : false, typedPeer: false });
    }
  }

  private sayHello(reply: boolean) {
    const t = this.transport;
    if (!t) return;
    void this.sendRaw(t, 'hi', buildHello(this.state.typedSelf, reply));
  }

  private async sendRaw(t: ChatTransport, event: ChatEvent, payload: object): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const ok = await Promise.race([
        t.send(event, payload),
        new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(false), CHAT_LIMITS.sendTimeoutMs);
        }),
      ]);
      return ok === true;
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // ---- settings ---------------------------------------------------------------------------------------------------
  /** Turn typed messages on / off for this player. The other player is told so their app can show or hide the box. */
  setTyped(on: boolean): void {
    if (this.state.typedSelf === on) return;
    this.set({ typedSelf: on });
    if (this.state.ready) this.sayHello(true);
  }

  setMuted(on: boolean): void {
    if (this.state.muted === on) return;
    this.set({ muted: on, unread: on ? 0 : this.state.unread });
  }

  setFilter(on: boolean): void {
    if (this.state.filterOn !== on) this.set({ filterOn: on });
  }

  /** Tell the session whether the chat panel is showing, so unread typed messages are counted only when it is not. */
  setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    if (open && this.state.unread) this.set({ unread: 0 });
  }

  /** The last few things the other player sent (for a report), oldest first. */
  recentFromPeer(n = 6): string[] {
    return this.state.messages
      .filter((m) => m.from === 'peer')
      .slice(-n)
      .map((m) => m.text);
  }

  // ---- sending ----------------------------------------------------------------------------------------------------
  sendEmoji(id: string): Promise<SendResult> {
    return this.sendCatalog('emoji', id);
  }

  sendPhrase(id: string): Promise<SendResult> {
    return this.sendCatalog('phrase', id);
  }

  private async sendCatalog(kind: 'emoji' | 'phrase', id: string): Promise<SendResult> {
    try {
      const text = kind === 'emoji' ? emojiOf(id) : phraseOf(id);
      if (this.state.muted) return 'muted';
      if (!text) return 'empty';
      const t = this.transport;
      if (!t || !this.state.ready) return 'offline';
      if (!this.outReaction.allow(this.now())) return 'slow_down';
      const msg = this.push({ from: 'self', kind, text });
      this.effect('self', kind, text);
      const ok = await this.sendRaw(t, 'rx', buildReaction(kind, id));
      if (!ok) {
        this.markFailed(msg.id);
        return 'offline';
      }
      return 'ok';
    } catch {
      return 'offline';
    }
  }

  async sendText(raw: string): Promise<SendResult> {
    try {
      if (this.state.muted) return 'muted';
      const text = cleanText(raw);
      if (!text) return 'empty';
      const t = this.transport;
      if (!t || !this.state.ready) return 'offline';
      if (!this.state.typedSelf) return 'typed_off';
      if (!this.state.secure) return 'unavailable';
      if (!this.state.typedPeer) return 'peer_typed_off';
      if (!this.outText.allow(this.now())) return 'slow_down';
      const msg = this.push({ from: 'self', kind: 'text', text });
      const ok = await this.sendRaw(t, 'tx', buildText(text));
      if (!ok) {
        this.markFailed(msg.id);
        return 'offline';
      }
      return 'ok';
    } catch {
      return 'offline';
    }
  }

  private markFailed(id: number) {
    this.set({ messages: this.state.messages.map((m) => (m.id === id ? { ...m, failed: true } : m)) });
  }

  // ---- receiving --------------------------------------------------------------------------------------------------
  private receive(event: string, payload: unknown) {
    try {
      const msg = parseIncoming(event, payload);
      if (!msg) return;
      if (msg.event === 'hi') {
        this.set({ typedPeer: msg.typed });
        if (!msg.reply) this.sayHello(true);
        return;
      }
      if (this.state.muted) return;
      if (msg.event === 'rx') {
        if (!this.inReaction.allow(this.now())) return;
        const text = msg.kind === 'emoji' ? emojiOf(msg.id) : phraseOf(msg.id);
        if (!text) return;
        this.push({ from: 'peer', kind: msg.kind, text });
        this.effect('peer', msg.kind, text);
        return;
      }
      // Typed text: only if this player turned it on, on the private channel.
      if (!this.state.typedSelf || !this.state.secure) return;
      if (!this.inText.allow(this.now())) return;
      let text = msg.text;
      if (this.state.filterOn) {
        try {
          text = (this.deps.filter ?? ((x: string) => x))(text);
        } catch {
          // Keep the cleaned text.
        }
      }
      this.push({ from: 'peer', kind: 'text', text });
      if (!this.panelOpen) this.set({ unread: this.state.unread + 1 });
      this.effect('peer', 'text', text);
    } catch {
      // A malformed or hostile message must never reach the game.
    }
  }
}
