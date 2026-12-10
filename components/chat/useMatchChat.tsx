import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { chatEnabled, createChatSession } from '../../lib/chat';
import { useUsableHeight } from '../../lib/useLayout';
import { DEFAULT_CHAT_PREFS, loadChatPrefs, saveChatPrefs, type ChatPrefs } from '../../lib/chat/prefs';
import { reportPlayer, type ReportReason } from '../../lib/chat/report';
import type { ChatSession, SendResult } from '../../lib/chat/session';
import { useLayout } from '../../lib/useLayout';
import type { ChatApi } from './chatApi';
import { ChatActionButton, ReactActionButton } from './ChatActions';
import { ChatBoundary } from './ChatBoundary';
import { EffectLayer } from './ChatEffects';
import { ChatPanel, DOCK_HEIGHT } from './ChatPanel';
import { ReactionTray } from './ReactionTray';
import { useChatState } from './useChatState';

type Options = {
  gameId?: string;
  /** A real game against a person is in progress (not practice, not finished). */
  live: boolean;
  opponentId?: string | null;
  opponentName: string;
  /** Number of moves played so far: a new move closes the quick tray so it never sits over the board. */
  moveCount: number;
};

type Result = {
  /** The React + Chat buttons: put them inside the game's action row. */
  actionButtons: ReactNode;
  /** Wraps the action row so the quick tray can pop up above it. */
  wrapActions: (row: ReactNode) => ReactNode;
  /** Desktop browser only: the docked chat panel (side column), pass in GameFrame's `extra`. */
  panel: ReactNode;
  /** Phones and narrow windows: render once inside the game screen, on top of the game (the chat sheet). */
  overlay: ReactNode;
  /** Wrap the opponent's / your own player bar so reactions can float out of it. */
  wrapOpponentBar: (bar: ReactNode) => ReactNode;
  wrapSelfBar: (bar: ReactNode) => ReactNode;
};

const identity = (n: ReactNode) => n;
const NOTHING: Result = { actionButtons: null, wrapActions: identity, panel: null, overlay: null, wrapOpponentBar: identity, wrapSelfBar: identity };

const NOTICE_MS = 3200;
const TRAY_IDLE_MS = 9000;

/**
 * The only thing the game screen touches in the chat module. It owns one ChatSession per game screen and hands back
 * the pieces to place. It never reads or changes game state, and it does not subscribe to chat state itself, so a
 * message arriving re-renders only the small chat components - never the board.
 */
export function useMatchChat(o: Options): Result {
  const supported = chatEnabled;
  const { wide } = useLayout();
  const windowHeight = useUsableHeight();
  const sessionRef = useRef<ChatSession | null>(null);
  if (supported && !sessionRef.current) sessionRef.current = createChatSession(); // no I/O: just an object
  const session = sessionRef.current;

  const [trayOpen, setTrayOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const prefsRef = useRef<ChatPrefs>(DEFAULT_CHAT_PREFS);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);
  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const updatePrefs = (patch: Partial<ChatPrefs>) => {
    prefsRef.current = { ...prefsRef.current, ...patch };
    saveChatPrefs(prefsRef.current);
  };

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    loadChatPrefs().then((p) => {
      if (cancelled) return;
      prefsRef.current = p;
      setPrefsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [supported]);

  // Start / stop with the game. The cleanup leaves the channel.
  const { gameId, live, opponentId, opponentName, moveCount } = o;
  const opponentIdRef = useRef(opponentId);
  opponentIdRef.current = opponentId;
  useEffect(() => {
    if (!session || !prefsLoaded || !gameId || !live) return;
    const p = prefsRef.current;
    const muted = !!opponentIdRef.current && p.muted.includes(opponentIdRef.current);
    session.start(gameId, { typed: p.typed, muted, filter: p.filter });
    return () => {
      session.stop();
      setTrayOpen(false);
      setPanelOpen(false);
    };
  }, [session, prefsLoaded, gameId, live]);

  // The opponent's profile arrives a moment after the game: apply a stored mute as soon as we know who they are.
  useEffect(() => {
    if (!session || !prefsLoaded || !opponentId) return;
    if (prefsRef.current.muted.includes(opponentId)) session.setMuted(true);
  }, [session, prefsLoaded, opponentId]);

  useEffect(() => {
    session?.setPanelOpen(panelOpen);
  }, [session, panelOpen]);
  useEffect(() => {
    return () => session?.stop();
  }, [session]);

  // A move was played: get the tray off the board.
  useEffect(() => {
    setTrayOpen(false);
  }, [moveCount]);

  // The tray closes itself when forgotten, and Escape closes whatever is open (browser).
  useEffect(() => {
    if (!trayOpen) return;
    const t = setTimeout(() => setTrayOpen(false), TRAY_IDLE_MS);
    return () => clearTimeout(t);
  }, [trayOpen, notice]);
  useEffect(() => {
    if (Platform.OS !== 'web' || (!trayOpen && !panelOpen) || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (trayOpen) setTrayOpen(false);
      else setPanelOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [trayOpen, panelOpen]);

  const name = opponentName;
  const handle = useCallback(
    (r: SendResult): SendResult => {
      if (r === 'slow_down') flash('Slow down a little.');
      else if (r === 'offline') flash('Not connected yet — try again in a moment.');
      else if (r === 'typed_off') flash('Turn on typed chat first.');
      else if (r === 'peer_typed_off') flash(`${name} hasn’t turned on typed chat.`);
      else if (r === 'unavailable') flash('Typed chat isn’t available right now.');
      else if (r === 'muted') flash(`You blocked ${name}’s messages. Unblock to chat.`);
      return r;
    },
    [flash, name],
  );

  const api: ChatApi | null = useMemo(() => {
    if (!session) return null;
    return {
      sendEmoji: async (id) => handle(await session.sendEmoji(id)),
      sendPhrase: async (id) => handle(await session.sendPhrase(id)),
      sendText: async (text) => handle(await session.sendText(text)),
      setTyped: (on) => {
        session.setTyped(on);
        updatePrefs({ typed: on });
      },
      setMuted: (on) => {
        session.setMuted(on);
        const id = opponentIdRef.current;
        if (id) {
          const rest = prefsRef.current.muted.filter((x) => x !== id);
          updatePrefs({ muted: on ? [...rest, id] : rest });
        }
      },
      setFilter: (on) => {
        session.setFilter(on);
        updatePrefs({ filter: on });
      },
      report: async (reason: ReportReason) => {
        const reportedId = opponentIdRef.current;
        if (!reportedId || !gameId) return false;
        return reportPlayer({ gameId, reportedId, reason, recent: session.recentFromPeer() });
      },
      canReport: !!opponentId && !!gameId,
      notice,
    };
    // updatePrefs only touches refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, handle, gameId, opponentId, notice]);

  if (!session || !api || !live) return NOTHING;

  // The side column is: header, move list (at least 100), this panel, the buttons. Whatever is left is ours.
  const dockHeight = Math.max(190, Math.min(DOCK_HEIGHT, windowHeight - 424));
  const closePanel = () => setPanelOpen(false);
  const openPanel = () => {
    setTrayOpen(false);
    setPanelOpen(true);
  };

  return {
    actionButtons: (
      <ChatBoundary>
        <ActionButtons session={session} trayOpen={trayOpen} panelOpen={panelOpen} onTray={() => setTrayOpen((v) => !v)} onPanel={() => (panelOpen ? closePanel() : openPanel())} />
      </ChatBoundary>
    ),
    wrapActions: (row) => (
      <View style={styles.actionsWrap}>
        {trayOpen ? (
          <ChatBoundary onError={() => setTrayOpen(false)}>
            <TrayHost
              session={session}
              api={api}
              wide={wide}
              onDone={() => setTrayOpen(false)}
              onMore={openPanel}
            />
          </ChatBoundary>
        ) : null}
        {row}
      </View>
    ),
    panel:
      panelOpen && wide ? (
        <ChatBoundary onError={closePanel}>
          <ChatPanel session={session} api={api} variant="docked" dockHeight={dockHeight} opponentName={opponentName} onClose={closePanel} />
        </ChatBoundary>
      ) : null,
    overlay:
      panelOpen && !wide ? (
        <ChatBoundary onError={closePanel}>
          <ChatPanel session={session} api={api} variant="sheet" opponentName={opponentName} onClose={closePanel} />
        </ChatBoundary>
      ) : null,
    wrapOpponentBar: (bar) => (
      <View style={styles.barWrap}>
        {bar}
        <ChatBoundary>
          <EffectLayer session={session} side="peer" />
        </ChatBoundary>
      </View>
    ),
    wrapSelfBar: (bar) => (
      <View style={styles.barWrap}>
        {bar}
        <ChatBoundary>
          <EffectLayer session={session} side="self" />
        </ChatBoundary>
      </View>
    ),
  };
}

/** Reads chat state so only these two buttons re-render when the unread count changes. */
function ActionButtons({ session, trayOpen, panelOpen, onTray, onPanel }: { session: ChatSession; trayOpen: boolean; panelOpen: boolean; onTray: () => void; onPanel: () => void }) {
  const s = useChatState(session);
  return (
    <>
      <ReactActionButton open={trayOpen} onPress={onTray} />
      <ChatActionButton open={panelOpen} unread={s.unread} onPress={onPanel} />
    </>
  );
}

function TrayHost({ session, api, wide, onDone, onMore }: { session: ChatSession; api: ChatApi; wide: boolean; onDone: () => void; onMore: () => void }) {
  const s = useChatState(session);
  return (
    <ReactionTray
      wide={wide}
      waiting={!s.ready}
      notice={api.notice}
      onClose={onDone}
      onMore={onMore}
      onEmoji={(id) => {
        api.sendEmoji(id).then((r) => {
          if (r === 'ok') onDone();
        });
      }}
      onPhrase={(id) => {
        api.sendPhrase(id).then((r) => {
          if (r === 'ok') onDone();
        });
      }}
    />
  );
}

const styles = StyleSheet.create({
  // Above the board (and each other's neighbours) so floating emoji and speech bubbles are drawn over it.
  barWrap: { width: '100%', zIndex: 20 },
  actionsWrap: { width: '100%', zIndex: 30 },
});
