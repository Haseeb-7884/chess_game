import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chess } from 'chess.js';
import { boardTheme } from '../constants/theme';
import { LEVELS } from '../lib/engine';
import type { InProgressGame } from '../lib/localGames';
import { useLayout } from '../lib/useLayout';
import { ChessBoard } from './ChessBoard';
import { Icon } from './Icon';
import { ResumeCard } from './ResumeCard';
import { Tap } from './Tap';

type Props = {
  onPlay: () => void;
  onPlayComputer: () => void;
  onHistory: () => void;
  displayName: string;
  onProfile: () => void;
  onInbox?: () => void;
  pendingChallenges?: number;
  /** Signed in (false = playing as a guest, offline-only features). */
  signedIn: boolean;
  online: boolean;
  onSignIn: () => void;
  /** An unfinished game vs the computer, if one is saved. */
  savedComputerGame?: InProgressGame | null;
  onResumeComputer?: () => void;
};

// A pretty middlegame (Italian Game) shown on the desktop home page as a decorative board.
const DEMO_MOVES = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Nc3', 'Nxe4'];

export function HomeScreen({
  onPlay,
  onPlayComputer,
  onHistory,
  displayName,
  onProfile,
  onInbox,
  pendingChallenges = 0,
  signedIn,
  online,
  onSignIn,
  savedComputerGame,
  onResumeComputer,
}: Props) {
  const { shell, wide, width, height } = useLayout();
  const initial = (displayName || 'G').charAt(0).toUpperCase();
  const onlineAvailable = signedIn && online;

  const demo = useMemo(() => {
    const chess = new Chess();
    let last: { from: string; to: string } | null = null;
    for (const san of DEMO_MOVES) {
      const m = chess.move(san);
      last = { from: m.from, to: m.to };
    }
    return { fen: chess.fen(), last };
  }, []);

  const demoSize = Math.max(320, Math.min(520, Math.floor((height - 220) / 8) * 8, width - 640));

  function handlePlay() {
    if (!signedIn) onSignIn();
    else if (online) onPlay();
  }

  const playHint = !signedIn ? 'Sign in to play online' : !online ? 'Needs an internet connection' : null;

  const resumeCard =
    savedComputerGame && onResumeComputer ? (
      <ResumeCard
        title="Resume your game"
        subtitle={`vs Computer · ${LEVELS[savedComputerGame.level]?.label ?? ''} · ${savedComputerGame.moves} ${
          savedComputerGame.moves === 1 ? 'move' : 'moves'
        } played`}
        onPress={onResumeComputer}
      />
    ) : null;

  const buttons = (
    <View style={styles.actions}>
      {resumeCard}

      <Tap
        style={[styles.playButton, signedIn && !online && styles.dimmed]}
        hoverStyle={styles.playButtonHover}
        onPress={handlePlay}
        disabled={signedIn && !online}
      >
        <Icon name="lightning" color={boardTheme.dark} size={18} />
        <Text style={styles.playButtonText}>{signedIn ? 'Play 2-Player' : 'Sign in to Play Online'}</Text>
        <Icon name="chevronRight" color={boardTheme.dark} size={18} />
      </Tap>
      {playHint && signedIn && <Text style={styles.hint}>{playHint}</Text>}

      <Tap style={styles.computerButton} hoverStyle={styles.computerButtonHover} onPress={onPlayComputer}>
        <Icon name="cpu" color={boardTheme.selected} size={18} />
        <Text style={styles.computerText}>Play vs Computer</Text>
        <View style={styles.offlineBadge}>
          <Text style={styles.offlineBadgeText}>Works offline</Text>
        </View>
      </Tap>

      {/* On phones the History tab already lives in the bottom bar. */}
      {shell && (
        <Tap style={styles.historyButton} hoverStyle={styles.historyButtonHover} onPress={onHistory} pressScale={1}>
          <Icon name="history" color={boardTheme.light} size={16} />
          <Text style={styles.historyText}>Game history & replays</Text>
        </Tap>
      )}
    </View>
  );

  const offlineBanner = !online ? (
    <View style={styles.offlineBanner}>
      <View style={styles.offlineDot} />
      <Text style={styles.offlineBannerText}>You’re offline — Play vs Computer still works.</Text>
    </View>
  ) : null;

  // Desktop: text + buttons on the left, a showcase board on the right.
  if (wide) {
    return (
      <ScrollView contentContainerStyle={styles.wideScroll} showsVerticalScrollIndicator={false}>
        <View style={styles.wideRow}>
          <View style={styles.wideLeft}>
            {offlineBanner}
            <Text style={styles.eyebrow}>PREMIUM CHESS</Text>
            <Text style={styles.wideTitle}>Your Move.</Text>
            <Text style={styles.wideTagline}>
              Play a friend anywhere in the world, or sharpen your game against the computer — even with no internet.
              Every move is recorded so you can replay any game.
            </Text>
            {buttons}
            {!signedIn && (
              <Text style={styles.guestNote}>
                Playing as a guest. Create a free account to play online and keep your rating.
              </Text>
            )}
          </View>
          <View style={styles.wideRight}>
            <ChessBoard
              size={demoSize}
              fen={demo.fen}
              interactive={false}
              showStatus={false}
              orientation="w"
              highlightMove={demo.last}
            />
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={styles.container}>
      {!shell && (
        <View style={styles.topBar}>
          <View style={styles.brand}>
            <View style={styles.brandBadge}>
              <Icon name="crown" color={boardTheme.dark} size={18} filled />
            </View>
            <Text style={styles.brandText}>Chessverse</Text>
          </View>

          <View style={styles.topRight}>
            {onInbox && (
              <Pressable style={styles.roundButton} onPress={onInbox} hitSlop={10}>
                <Icon name="bell" size={18} />
                {pendingChallenges > 0 && (
                  <View style={styles.bellBadge}>
                    <Text style={styles.bellBadgeText}>{pendingChallenges > 9 ? '9+' : pendingChallenges}</Text>
                  </View>
                )}
              </Pressable>
            )}
            {signedIn ? (
              <Pressable style={styles.profile} onPress={onProfile} hitSlop={10}>
                <View style={styles.profileText}>
                  <Text style={styles.welcome}>Welcome back</Text>
                  <Text style={styles.name} numberOfLines={1}>
                    {displayName ? `Hi, ${displayName}` : 'Hi'}
                  </Text>
                </View>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initial}</Text>
                </View>
              </Pressable>
            ) : (
              <Pressable style={styles.signInPill} onPress={onSignIn} hitSlop={10}>
                <Text style={styles.signInText}>Sign in</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.hero}
        showsVerticalScrollIndicator={false}
      >
        {offlineBanner}
        <View style={styles.heroIconWrap}>
          <View style={styles.sparkleTopRight}>
            <Icon name="sparkle" color={boardTheme.selected} size={20} />
          </View>
          <View style={styles.badge}>
            <Icon name="crown" color={boardTheme.selected} size={56} />
          </View>
          <View style={styles.sparkleBottomLeft}>
            <Icon name="sparkle" color={boardTheme.selected} size={15} />
          </View>
        </View>

        <Text style={styles.title}>Your Move.</Text>
        <Text style={styles.tagline}>Challenge a friend or the machine in the world's most timeless game.</Text>

        {buttons}

        {!signedIn && <Text style={styles.guestNote}>Playing as a guest — sign in to play online.</Text>}
        <Text style={styles.footnote}>Premium chess · Built for the love of the game</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: boardTheme.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { color: boardTheme.light, fontSize: 18, fontWeight: '800' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  roundButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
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
  profile: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  profileText: { alignItems: 'flex-end' },
  welcome: { color: boardTheme.light, opacity: 0.5, fontSize: 11 },
  name: { color: boardTheme.light, fontSize: 13, fontWeight: '700', maxWidth: 110 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: boardTheme.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: boardTheme.dark, fontWeight: '800', fontSize: 15 },
  signInPill: { backgroundColor: boardTheme.selected, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9 },
  signInText: { color: boardTheme.dark, fontWeight: '800', fontSize: 13 },
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 16 },
  heroIconWrap: { width: 190, height: 190, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  badge: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: boardTheme.surface,
    borderWidth: 1.5,
    borderColor: 'rgba(240, 234, 214, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleTopRight: { position: 'absolute', top: 16, right: 10, zIndex: 1 },
  sparkleBottomLeft: { position: 'absolute', bottom: 28, left: 10, zIndex: 1 },
  title: { color: boardTheme.light, fontSize: 36, fontWeight: '800', letterSpacing: 0.5 },
  tagline: {
    color: boardTheme.light,
    opacity: 0.6,
    fontSize: 15,
    marginTop: 14,
    marginBottom: 32,
    textAlign: 'center',
    lineHeight: 21,
  },
  actions: { width: '100%', alignItems: 'center', gap: 14 },
  playButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: boardTheme.selected,
    paddingVertical: 17,
    borderRadius: 14,
    gap: 10,
  },
  dimmed: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
  playButtonHover: { backgroundColor: '#E5B352' },
  playButtonText: { color: boardTheme.dark, fontWeight: '800', fontSize: 17, letterSpacing: 0.5 },
  hint: { color: boardTheme.light, opacity: 0.5, fontSize: 12, marginTop: -6 },
  computerButton: {
    width: '100%',
    borderWidth: 1.5,
    borderColor: 'rgba(217, 164, 65, 0.55)',
    backgroundColor: 'rgba(217, 164, 65, 0.08)',
    paddingVertical: 15,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  computerButtonHover: { backgroundColor: 'rgba(217, 164, 65, 0.16)' },
  computerText: { color: boardTheme.light, fontWeight: '800', fontSize: 16 },
  offlineBadge: {
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  offlineBadgeText: { color: '#4ADE80', fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  historyButton: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10 },
  historyButtonHover: { backgroundColor: 'rgba(240, 234, 214, 0.06)' },
  historyText: { color: boardTheme.light, opacity: 0.65, fontWeight: '700', fontSize: 13 },
  guestNote: { color: boardTheme.light, opacity: 0.5, fontSize: 12, marginTop: 16, textAlign: 'center' },
  footnote: { color: boardTheme.light, opacity: 0.35, fontSize: 12, marginTop: 28, textAlign: 'center' },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(220, 38, 38, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginBottom: 18,
  },
  offlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: boardTheme.check },
  offlineBannerText: { color: boardTheme.light, fontSize: 12, fontWeight: '700', opacity: 0.85 },
  // Desktop layout
  wideScroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 32 },
  wideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 64,
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
  },
  wideLeft: { flex: 1, maxWidth: 460, alignItems: 'flex-start' },
  wideRight: { alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: boardTheme.selected, fontSize: 12, fontWeight: '800', letterSpacing: 2, marginBottom: 10 },
  wideTitle: { color: boardTheme.light, fontSize: 56, fontWeight: '800', letterSpacing: 0.5 },
  wideTagline: {
    color: boardTheme.light,
    opacity: 0.62,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 14,
    marginBottom: 32,
  },
});
