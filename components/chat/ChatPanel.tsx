// The chat itself: the message list, the box to type in (only when BOTH players switched typed chat on), the quick
// reactions and phrases, and the options menu (mute, hide swear words, report). One component for both places:
// docked in the desktop side column, or as a bottom sheet over the lower part of the game on phones.
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { MAX_TEXT } from '../../lib/chat/protocol';
import type { ChatMessage, ChatSession } from '../../lib/chat/session';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import type { ChatApi } from './chatApi';
import { afterModalClose } from '../../lib/modalSwap';
import { useUsableHeight } from '../../lib/useLayout';
import { ChatMenu, ReportDialog } from './ChatMenu';
import { QuickPicker } from './QuickPicker';
import { useChatState } from './useChatState';
import { makeStyles, useTheme } from '../../lib/theme';

/** Tallest the docked (desktop) panel gets; the hook shrinks it on short windows. */
export const DOCK_HEIGHT = 300;

type Props = {
  session: ChatSession;
  api: ChatApi;
  variant: 'sheet' | 'docked';
  /** Docked only: the height to use (shrinks on short windows so the action buttons stay on screen). */
  dockHeight?: number;
  opponentName: string;
  onClose: () => void;
};

export function ChatPanel({ session, api, variant, dockHeight = DOCK_HEIGHT, opponentName, onClose }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const s = useChatState(session);
  const height = useUsableHeight();
  const [draft, setDraft] = useState('');
  const [quick, setQuick] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const docked = variant === 'docked';

  const mode: 'muted' | 'off' | 'connecting' | 'unavailable' | 'waiting' | 'on' = s.muted
    ? 'muted'
    : !s.typedSelf
      ? 'off'
      : !s.ready
        ? 'connecting'
        : !s.secure
          ? 'unavailable'
          : !s.typedPeer
            ? 'waiting'
            : 'on';

  const submit = async () => {
    const text = draft;
    if (!text.trim()) return;
    setDraft('');
    const r = await api.sendText(text);
    if (r !== 'ok' && r !== 'offline') setDraft(text); // nothing was sent: keep what they wrote
  };

  const pickEmoji = (id: string) => {
    api.sendEmoji(id);
    setQuick(false);
  };
  const pickPhrase = (id: string) => {
    api.sendPhrase(id);
    setQuick(false);
  };

  const body = (
    <View style={[styles.panel, docked ? { height: dockHeight } : { height: Math.min(400, Math.round(height * 0.56)) }]} testID="chat-panel">
      <View style={styles.header}>
        <View style={styles.titleCol}>
          <Text style={styles.title} numberOfLines={1}>
            Chat with {opponentName}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1} testID="chat-status">
            {!s.ready ? 'Connecting…' : s.muted ? 'Blocked' : 'Messages are never saved'}
          </Text>
        </View>
        <Tap style={styles.iconBtn} onPress={() => setMenu(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Chat options" testID="chat-options">
          <Icon name="more" size={18} />
        </Tap>
        <Tap style={styles.iconBtn} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close chat" testID="chat-close">
          <Icon name="close" size={18} />
        </Tap>
      </View>

      <ScrollView
        ref={scroller}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => {
          if (mode === 'on') scroller.current?.scrollToEnd({ animated: true });
        }}
        keyboardShouldPersistTaps="handled"
        testID="chat-messages"
      >
        {mode !== 'on' ? (
          // Typed chat is not available (off, waiting, muted ...): say why, and offer the quick reactions right here.
          <View style={styles.infoBox}>
            {mode === 'off' ? (
              <>
                <Text style={styles.infoTitle}>Typed chat is off</Text>
                <Text style={styles.infoText}>Reactions and quick phrases always work. Typed messages need you and {opponentName} to both turn them on. Links are blocked.</Text>
                <Tap style={styles.turnOn} onPress={() => api.setTyped(true)} accessibilityRole="button" testID="chat-turn-on-typed">
                  <Text style={styles.turnOnText}>Turn on typed chat</Text>
                </Tap>
              </>
            ) : mode === 'muted' ? (
              <>
                <Text style={styles.infoText}>You blocked {opponentName}’s messages. You won’t see anything they send.</Text>
                <Tap style={styles.turnOn} onPress={() => api.setMuted(false)} accessibilityRole="button" testID="chat-unmute">
                  <Text style={styles.turnOnText}>Unblock</Text>
                </Tap>
              </>
            ) : (
              <Text style={styles.infoText} testID="chat-mode-note">
                {mode === 'connecting'
                  ? 'Connecting… typed messages will work in a moment.'
                  : mode === 'unavailable'
                    ? 'Typed chat isn’t available right now. Reactions and quick phrases still work.'
                    : `${opponentName} hasn’t turned on typed chat. Reactions and quick phrases still work.`}
              </Text>
            )}
            {mode !== 'muted' ? <QuickPicker onEmoji={pickEmoji} onPhrase={pickPhrase} disabled={!s.ready} /> : null}
          </View>
        ) : null}
        {s.messages.length === 0 ? (
          <Text style={styles.empty}>Nothing here yet. Send a reaction or a quick phrase.</Text>
        ) : (
          s.messages.map((m) => <Message key={m.id} m={m} />)
        )}
      </ScrollView>

      {api.notice ? (
        <Text style={styles.notice} accessibilityLiveRegion="polite" testID="chat-notice">
          {api.notice}
        </Text>
      ) : null}

      {mode === 'on' ? (
        <View style={styles.footer}>
          {quick ? (
            <View style={styles.popover}>
              <QuickPicker onEmoji={pickEmoji} onPhrase={pickPhrase} />
            </View>
          ) : null}
          <View style={styles.inputRow}>
            <Tap style={[styles.smile, quick && styles.smileOn]} onPress={() => setQuick((v) => !v)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Quick reactions" testID="chat-quick-toggle">
              <Icon name="smile" size={20} color={quick ? colors.onAccent : colors.text} />
            </Tap>
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              placeholder="Type a message"
              placeholderTextColor={colors.inkText(0.4)}
              maxLength={MAX_TEXT}
              returnKeyType="send"
              blurOnSubmit={false}
              onSubmitEditing={submit}
              autoCorrect
              accessibilityLabel="Message"
              testID="chat-input"
            />
            <Tap
              style={[styles.send, !draft.trim() && styles.sendOff]}
              disabled={!draft.trim()}
              onPress={submit}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              testID="chat-send"
            >
              <Icon name="send" size={18} color={colors.onAccent} />
            </Tap>
          </View>
        </View>
      ) : null}

      {menu ? (
        <ChatMenu
          opponentName={opponentName}
          typedSelf={s.typedSelf}
          muted={s.muted}
          filterOn={s.filterOn}
          canReport={api.canReport}
          onToggleTyped={() => api.setTyped(!s.typedSelf)}
          onToggleMute={() => api.setMuted(!s.muted)}
          onToggleFilter={() => api.setFilter(!s.filterOn)}
          onReport={() => {
            setMenu(false);
            afterModalClose(() => setReporting(true));
          }}
          onClose={() => setMenu(false)}
        />
      ) : null}
      {reporting ? <ReportDialog opponentName={opponentName} onSubmit={api.report} onClose={() => setReporting(false)} /> : null}
    </View>
  );

  if (docked) return body;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetHost} pointerEvents="box-none">
      {body}
    </KeyboardAvoidingView>
  );
}

function Message({ m }: { m: ChatMessage }) {
  const styles = useStyles();
  const mine = m.from === 'self';
  if (m.kind === 'emoji') {
    return (
      <View style={[styles.row, mine ? styles.rowSelf : styles.rowPeer]}>
        <Text style={styles.bigEmoji} accessibilityLabel={mine ? 'You reacted' : 'They reacted'}>
          {m.text}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.row, mine ? styles.rowSelf : styles.rowPeer]}>
      <View style={[styles.bubble, mine ? styles.bubbleSelf : styles.bubblePeer, m.kind === 'phrase' && styles.bubblePhrase]} testID={`chat-msg-${mine ? 'self' : 'peer'}`}>
        <Text style={[styles.bubbleText, mine && styles.bubbleTextSelf]}>{m.text}</Text>
      </View>
      {m.failed ? <Text style={styles.failed}>Not sent</Text> : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  sheetHost: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingBottom: 8 },
  panel: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleCol: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontSize: 15, fontWeight: '800' },
  subtitle: { color: colors.inkText(0.5), fontSize: 11 },
  iconBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1, minHeight: 40 },
  listContent: { paddingVertical: 4, gap: 6, flexGrow: 1, justifyContent: 'flex-end' },
  empty: { color: colors.inkText(0.5), fontSize: 13, textAlign: 'center', paddingVertical: 8 },
  row: { maxWidth: '100%', gap: 2 },
  rowSelf: { alignItems: 'flex-end' },
  rowPeer: { alignItems: 'flex-start' },
  bigEmoji: { fontSize: 30 },
  bubble: { maxWidth: '82%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  bubbleSelf: { backgroundColor: colors.accent, borderBottomRightRadius: 4 },
  bubblePeer: { backgroundColor: colors.ink(0.12), borderBottomLeftRadius: 4 },
  bubblePhrase: {},
  bubbleText: { color: colors.text, fontSize: 14, lineHeight: 19 },
  bubbleTextSelf: { color: colors.onAccent, fontWeight: '600' },
  failed: { color: colors.dl('#FF8A80', '#B91C1C'), fontSize: 11 },
  notice: { color: colors.accentText, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  footer: { gap: 6 },
  popover: {
    backgroundColor: colors.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  smile: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center' },
  smileOn: { backgroundColor: colors.accent },
  input: {
    flex: 1,
    minWidth: 0,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 15,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.4 },
  infoBox: { gap: 6 },
  infoTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  infoText: { color: colors.inkText(0.7), fontSize: 12, lineHeight: 16 },
  turnOn: { alignSelf: 'flex-start', backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 14 },
  turnOnText: { color: colors.onAccent, fontWeight: '800', fontSize: 13 },
}));
