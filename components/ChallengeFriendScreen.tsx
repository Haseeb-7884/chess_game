import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { boardTheme, edge } from '../constants/theme';
import {
  cancelChallenge,
  createGame,
  declineChallenge,
  fetchGame,
  joinGame,
  subscribeToGame,
  type GameRow,
} from '../lib/game';
import { makeJoinLink } from '../lib/links';
import { searchMembers, type Profile } from '../lib/profile';
import { describeGame, toMs, type TimeControl } from '../lib/timeControls';
import type { ChallengeInbox } from '../lib/useChallenges';
import { Icon } from './Icon';
import { QrScannerScreen } from './QrScannerScreen';
import { TimeControlPicker } from './TimeControlPicker';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';
import { useLayout } from '../lib/useLayout';
import { useAppActive } from '../lib/useAppState';
import { usePowerSaver } from '../lib/power';

type Props = {
  onBack: () => void;
  userId?: string;
  timeControl: TimeControl;
  onTimeControlChange: (tc: TimeControl) => void;
  inbox: ChallengeInbox;
  onOpenInbox: () => void;
  onGameReady: (gameId: string, color: 'w' | 'b') => void;
};

function colorFor(game: GameRow, userId: string): 'w' | 'b' {
  return game.white_id === userId ? 'w' : 'b';
}

export function ChallengeFriendScreen({
  onBack,
  userId,
  timeControl,
  onTimeControlChange,
  inbox,
  onOpenInbox,
  onGameReady,
}: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const { shell, wide } = useLayout();
  const [hostGame, setHostGame] = useState<GameRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const [query, setQuery] = useState('');
  const [members, setMembers] = useState<Profile[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [sendingIds, setSendingIds] = useState<Set<string>>(new Set());
  const [challengeError, setChallengeError] = useState<string | null>(null);

  const [busyChallengeId, setBusyChallengeId] = useState<string | null>(null);
  const [inboxError, setInboxError] = useState<string | null>(null);

  const readyRef = useRef(false);
  const hostGameRef = useRef<GameRow | null>(null);
  const appActive = useAppActive();
  const powerSaver = usePowerSaver();
  hostGameRef.current = hostGame;

  const { timeControlMs, incrementMs, delayMs } = toMs(timeControl);
  const sentTo = new Set(inbox.sent.map((g) => g.invited_id));

  // Username search (empty query = top members by rating). Server-side, debounced.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setMembersLoading(true);
    const timer = setTimeout(
      () => {
        searchMembers(userId, query).then((list) => {
          if (cancelled) return;
          setMembers(list);
          setMembersLoading(false);
        });
      },
      query.trim() ? 300 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId, query]);

  // While my invite-link room is open: watch for a friend joining (realtime + 3s poll fallback).
  // Waiting for a friend to join the invite room: realtime is the main signal, this re-check is the safety net. It
  // pauses while the app is in the background (checks again the moment it returns) and slows down in power saver.
  useEffect(() => {
    if (!hostGame || !userId || !appActive) return;
    const roomId = hostGame.id;
    let cancelled = false;
    function check(game: GameRow | null) {
      if (cancelled || readyRef.current) return;
      if (game && game.status === 'active' && game.black_id) {
        readyRef.current = true;
        onGameReady(game.id, colorFor(game, userId!));
      }
    }
    const unsubscribe = subscribeToGame(roomId, check);
    fetchGame(roomId).then(check);
    const timer = setInterval(
      () => {
        fetchGame(roomId).then(check);
      },
      powerSaver ? 6000 : 3000
    );
    return () => {
      cancelled = true;
      unsubscribe();
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostGame?.id, userId, appActive, powerSaver]);

  // Leaving the screen with an unclaimed invite-link room: close it so it doesn't linger.
  useEffect(() => {
    return () => {
      const room = hostGameRef.current;
      if (room && !readyRef.current) cancelChallenge(room.id).catch(() => {});
    };
  }, []);

  function handleTimeControlChange(tc: TimeControl) {
    // An open invite was created with the old time control - close it; creating again uses the new one.
    const room = hostGameRef.current;
    if (room) {
      cancelChallenge(room.id).catch(() => {});
      setHostGame(null);
    }
    onTimeControlChange(tc);
  }

  async function handleCreateInvite() {
    if (!userId) return;
    setCreating(true);
    setCreateError(null);
    try {
      const game = await createGame(userId, { timeControlMs, incrementMs, delayMs });
      readyRef.current = false;
      setHostGame(game);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create an invite.');
    } finally {
      setCreating(false);
    }
  }

  async function handleCancelInvite() {
    const room = hostGameRef.current;
    setHostGame(null);
    if (room) await cancelChallenge(room.id).catch(() => {});
  }

  async function handleShare() {
    if (!hostGame) return;
    const link = makeJoinLink(hostGame.room_code);
    const message =
      `Play me on Chessverse (${describeGame(hostGame)}).\n` +
      `Room code: ${hostGame.room_code}\n${link}`;
    try {
      await Share.share({ message });
    } catch {
      // Browsers without the share sheet: copy the link instead.
      const clipboard = (globalThis as any).navigator?.clipboard;
      if (clipboard?.writeText) {
        try {
          await clipboard.writeText(link);
          setNotice('Invite link copied.');
          setTimeout(() => setNotice(null), 2500);
        } catch {
          setNotice('Could not share the link.');
        }
      } else {
        setNotice('Sharing isn’t available here — give your friend the room code.');
      }
    }
  }

  async function joinWithCode(code: string) {
    if (!userId || !code.trim()) return;
    setJoining(true);
    setJoinError(null);
    try {
      const game = await joinGame(code);
      readyRef.current = true;
      onGameReady(game.id, colorFor(game, userId));
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Could not join that room.');
    } finally {
      setJoining(false);
    }
  }

  async function handleAccept(game: GameRow) {
    if (!userId) return;
    setBusyChallengeId(game.id);
    setInboxError(null);
    try {
      const updated = await joinGame(game.room_code);
      readyRef.current = true;
      onGameReady(updated.id, colorFor(updated, userId));
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : 'Could not accept that challenge.');
      setBusyChallengeId(null);
      inbox.refresh();
    }
  }

  async function handleDecline(game: GameRow) {
    setBusyChallengeId(game.id);
    setInboxError(null);
    try {
      await declineChallenge(game.id);
      await inbox.refresh();
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : 'Could not decline that challenge.');
    } finally {
      setBusyChallengeId(null);
    }
  }

  async function handleChallenge(member: Profile) {
    if (!userId || sentTo.has(member.id)) return;
    setSendingIds((prev) => new Set(prev).add(member.id));
    setChallengeError(null);
    try {
      await createGame(userId, { invitedId: member.id, timeControlMs, incrementMs, delayMs });
      await inbox.refresh();
    } catch (err) {
      setChallengeError(err instanceof Error ? err.message : 'Could not send that challenge.');
    } finally {
      setSendingIds((prev) => {
        const next = new Set(prev);
        next.delete(member.id);
        return next;
      });
    }
  }

  const header = (
    <View style={styles.header}>
      <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
        <Icon name="chevronLeft" size={18} />
      </Tap>
      <View style={styles.titleBadge}>
        <Icon name="handshake" color={colors.accentText} size={16} />
      </View>
      <Text style={styles.title}>Play with Friends</Text>
      <View style={styles.headerSpacer} />
      {userId && (
        <Tap onPress={onOpenInbox} hitSlop={10} style={styles.bellButton} accessibilityLabel={inbox.incoming.length > 0 ? `Challenges, ${inbox.incoming.length} waiting` : 'Challenges'}>
          <Icon name="bell" size={18} />
          {inbox.incoming.length > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{inbox.incoming.length > 9 ? '9+' : inbox.incoming.length}</Text>
            </View>
          )}
        </Tap>
      )}
    </View>
  );

  if (!userId) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.signInPrompt}>
          <Text style={styles.signInText}>Sign in to challenge a friend to a real-time match.</Text>
        </View>
      </View>
    );
  }

  if (scanning) {
    return (
      <QrScannerScreen
        onBack={() => setScanning(false)}
        onCode={(code) => {
          setScanning(false);
          setJoinCode(code);
          joinWithCode(code);
        }}
      />
    );
  }

  const leftEl = (
    <>
      <TimeControlPicker value={timeControl} onChange={handleTimeControlChange} collapsible />

      {inbox.incoming.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>Challenges for you ({inbox.incoming.length})</Text>
          <View style={styles.friendList}>
            {inbox.incoming.map((g) => {
              const challenger = inbox.profiles[g.white_id];
              const name = challenger?.username ?? 'A member';
              const initial = name.trim().charAt(0).toUpperCase() || '?';
              const busy = busyChallengeId === g.id;
              return (
                <View key={g.id} style={styles.friendRow}>
                  <View style={styles.friendAvatar}>
                    <Text style={styles.friendAvatarText}>{initial}</Text>
                  </View>
                  <View style={styles.friendInfo}>
                    <Text style={styles.friendName}>{name}</Text>
                    <Text style={styles.friendRating}>{describeGame(g)}</Text>
                  </View>
                  <Tap
                    style={[styles.declineButton, busy && styles.inviteButtonDisabled]}
                    onPress={() => handleDecline(g)}
                    disabled={busy}
                    hitSlop={6}
                    accessibilityLabel="Decline challenge"
                  >
                    <Icon name="close" size={14} />
                  </Tap>
                  <Tap
                    style={[styles.inviteButton, busy && styles.inviteButtonDisabled]}
                    onPress={() => handleAccept(g)}
                    disabled={busy}
                    hitSlop={6}
                  >
                    {busy ? (
                      <ActivityIndicator color={colors.onAccent} size="small" />
                    ) : (
                      <Text style={styles.inviteText}>Accept</Text>
                    )}
                  </Tap>
                </View>
              );
            })}
          </View>
          {inboxError && <Text style={styles.errorText}>{inboxError}</Text>}
        </>
      )}

      <Text style={styles.sectionLabel}>Invite by link or QR</Text>
      <View style={styles.codeCard}>
        {!hostGame ? (
          <>
            <Text style={styles.cardHint}>
              Create an invite, then share the link or let a friend scan the QR code — whoever opens it joins your
              game.
            </Text>
            {createError && <Text style={styles.errorText}>{createError}</Text>}
            <Tap
              style={[styles.primaryButton, creating && styles.inviteButtonDisabled]}
              onPress={handleCreateInvite}
              disabled={creating}
              hitSlop={{ top: 4, bottom: 4 }}
            >
              {creating ? (
                <ActivityIndicator color={colors.onAccent} size="small" />
              ) : (
                <>
                  <Icon name="qr" size={16} color={colors.onAccent} />
                  <Text style={styles.primaryButtonText}>Create invite</Text>
                </>
              )}
            </Tap>
          </>
        ) : (
          <>
            <Text style={styles.code}>{hostGame.room_code}</Text>
            <View style={styles.qrBox}>
              <QRCode
                value={makeJoinLink(hostGame.room_code)}
                size={148}
                color={colors.onAccent}
                backgroundColor={boardTheme.light}
              />
            </View>

            <View style={styles.cardActions}>
              <Tap style={styles.primaryButton} onPress={handleShare}>
                <Icon name="share" size={16} color={colors.onAccent} />
                <Text style={styles.primaryButtonText}>Share link</Text>
              </Tap>
              <Tap style={styles.secondaryButton} onPress={handleCancelInvite}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Tap>
            </View>

            <View style={styles.waitingRow}>
              <ActivityIndicator color={colors.accentText} size="small" />
              <Text style={styles.waitingText}>Waiting for your friend to join…</Text>
            </View>
          </>
        )}
        {notice && <Text style={styles.noticeText}>{notice}</Text>}
      </View>

      <Text style={styles.sectionLabel}>Have a code?</Text>
      <View style={styles.joinCard}>
        <View style={styles.joinRow}>
          <View style={styles.joinInputWrap}>
            <Icon name="search" color={colors.text} size={16} />
            <TextInput
              style={styles.joinInput}
              placeholder="Enter room code"
              placeholderTextColor={colors.inkText(0.35)}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
              value={joinCode}
              onChangeText={(text) => setJoinCode(text.toUpperCase())}
            />
          </View>
          {Platform.OS !== 'web' && (
            <Tap style={styles.scanButton} onPress={() => setScanning(true)} hitSlop={6} accessibilityLabel="Scan a friend’s QR code">
              <Icon name="qr" size={18} color={colors.accentText} />
            </Tap>
          )}
          <Tap
            style={[styles.joinButton, (joining || !joinCode.trim()) && styles.joinButtonDisabled]}
            onPress={() => joinWithCode(joinCode)}
            disabled={joining || !joinCode.trim()}
            hitSlop={6}
          >
            {joining ? (
              <ActivityIndicator color={colors.onAccent} size="small" />
            ) : (
              <Text style={styles.joinButtonText}>Join</Text>
            )}
          </Tap>
        </View>
        {joinError && <Text style={styles.errorText}>{joinError}</Text>}
      </View>
    </>
  );

  const rightEl = (
    <>
      <Text style={styles.sectionLabel}>
        {query.trim() ? `Players matching "${query.trim()}" (${members.length})` : `Players (${members.length})`}
      </Text>
      <View style={[styles.joinInputWrap, styles.searchWrap]}>
        <Icon name="search" color={colors.text} size={16} />
        <TextInput
          style={styles.joinInput}
          placeholder="Search by username"
          placeholderTextColor={colors.inkText(0.35)}
          autoCapitalize="none"
          autoCorrect={false}
          value={query}
          onChangeText={setQuery}
        />
        {query.length > 0 && (
          <Tap onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
            <Icon name="close" size={14} />
          </Tap>
        )}
      </View>
      {challengeError && <Text style={styles.errorText}>{challengeError}</Text>}

      {membersLoading ? (
        <ActivityIndicator color={colors.accentText} style={styles.codeSpinner} />
      ) : members.length === 0 ? (
        <Text style={styles.emptyText}>
          {query.trim() ? 'No members with that username.' : 'No other registered members yet.'}
        </Text>
      ) : (
        <View style={styles.friendList}>
          {members.map((m) => {
            const sending = sendingIds.has(m.id);
            const alreadySent = sentTo.has(m.id);
            const initial = m.username.trim().charAt(0).toUpperCase() || '?';
            return (
              <View key={m.id} style={styles.friendRow}>
                <View style={styles.friendAvatar}>
                  <Text style={styles.friendAvatarText}>{initial}</Text>
                </View>
                <View style={styles.friendInfo}>
                  <Text style={styles.friendName}>{m.username}</Text>
                  <Text style={styles.friendRating}>Rating {m.rating}</Text>
                </View>
                <Tap
                  style={[styles.inviteButton, (sending || alreadySent) && styles.inviteButtonDisabled]}
                  onPress={() => handleChallenge(m)}
                  disabled={sending || alreadySent}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                >
                  {sending ? (
                    <ActivityIndicator color={colors.onAccent} size="small" />
                  ) : alreadySent ? (
                    <Text style={styles.inviteText}>Sent</Text>
                  ) : (
                    <>
                      <Icon name="personAdd" color={colors.onAccent} size={13} />
                      <Text style={styles.inviteText}>Challenge</Text>
                    </>
                  )}
                </Tap>
              </View>
            );
          })}
        </View>
      )}
    </>
  );

  return (
    <View style={[styles.container, wide ? styles.containerWide : shell ? styles.containerShell : undefined]}>
      {header}

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {wide ? (
          <View style={styles.cols}>
            <View style={styles.colLeft}>{leftEl}</View>
            <View style={styles.colRight}>{rightEl}</View>
          </View>
        ) : (
          <>
            {leftEl}
            {rightEl}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1, paddingHorizontal: edge.screen, paddingTop: 8 },
  containerShell: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  containerWide: { width: '100%', maxWidth: 1040, alignSelf: 'center' },
  cols: { flexDirection: 'row', gap: 32, alignItems: 'flex-start' },
  colLeft: { flex: 1, minWidth: 0 },
  colRight: { flex: 1, minWidth: 0, marginTop: -18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  headerSpacer: { flex: 1 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.gold(0.14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  bellButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: boardTheme.check,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  signInPrompt: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  signInText: { color: colors.inkText(0.6), fontSize: 15, textAlign: 'center' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 16 },
  codeCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    marginBottom: 20,
    gap: 14,
  },
  cardHint: { color: colors.inkText(0.6), fontSize: 13, lineHeight: 19, textAlign: 'center' },
  cardActions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignSelf: 'stretch',
  },
  primaryButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
  secondaryButton: {
    borderWidth: 1.5,
    borderColor: colors.ink(0.18),
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  codeSpinner: { marginVertical: 20 },
  code: { color: colors.accentText, fontSize: 26, fontWeight: '800', letterSpacing: 3 },
  qrBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: boardTheme.light,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  waitingText: { color: colors.inkText(0.6), fontSize: 13 },
  noticeText: { color: colors.accentText, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  errorText: { color: boardTheme.legalCaptureRing, fontSize: 12, marginTop: 8, textAlign: 'center' },
  emptyText: { color: colors.inkText(0.5), fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  joinCard: { marginBottom: 20 },
  joinRow: { flexDirection: 'row', gap: 10 },
  joinInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.dl(colors.ink(0.08), '#FFFFFF'),
    borderWidth: 1,
    borderColor: colors.ink(0.18),
    borderRadius: 999,
    paddingHorizontal: 16,
  },
  // Not `flex: 0`: in the browser that collapses the search box to a 2 px line. Explicit sizing works everywhere.
  searchWrap: { flex: undefined, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', marginBottom: 12 },
  joinInput: {
    flex: 1,
    paddingVertical: 13,
    color: colors.text,
    fontSize: 15,
    letterSpacing: 1,
  },
  scanButton: {
    width: 46,
    borderRadius: 999,
    backgroundColor: colors.gold(0.14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinButton: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinButtonDisabled: { opacity: 0.4 },
  joinButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  sectionLabel: {
    color: colors.inkText(0.5),
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 10,
    marginTop: 18,
  },
  friendList: { gap: 10, marginBottom: 20 },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 12,
  },
  friendAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.ink(0.15),
  },
  friendAvatarText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  friendInfo: { flex: 1 },
  friendName: { color: colors.text, fontSize: 15, fontWeight: '700' },
  friendRating: { color: colors.inkText(0.5), fontSize: 12, marginTop: 2 },
  inviteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  declineButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteButtonDisabled: { opacity: 0.5 },
  inviteText: { color: colors.onAccent, fontWeight: '800', fontSize: 12 },
}));
