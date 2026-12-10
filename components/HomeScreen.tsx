import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View, Platform, useWindowDimensions } from 'react-native';
import { Chess } from 'chess.js';
import { boardTheme } from '../constants/theme';
import { LEVELS } from '../lib/engine';
import type { InProgressGame } from '../lib/localGames';
import { useLayout } from '../lib/useLayout';
import { ChessBoard } from './ChessBoard';
import { ChessMark } from './ChessMark';
import { Icon } from './Icon';
import { PieceGlyph } from './PieceGlyph';
import { ResumeCard } from './ResumeCard';
import { Tap } from './Tap';
import { ThemeIconButton } from './ThemeToggle';
import { ENGINE_NAME } from '../lib/brand';
import { makeStyles, useIconSide, useTheme } from '../lib/theme';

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
  /** Opens the opening / formation library. */
  onOpenLibrary?: () => void;
  /** How many openings + formations the player has unlocked so far. */
  unlockedCount?: number;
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
  onOpenLibrary,
  unlockedCount = 0,
}: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const iconSide = useIconSide();
  const { shell, wide, width, height } = useLayout();
  const initial = (displayName || 'G').charAt(0).toUpperCase();
  const onlineAvailable = signedIn && online;
  // Phone layout (native and narrow browser windows): slightly smaller buttons.
  // The redesign (smaller buttons, chess-piece icons, extra spacing) is for the phone app only;
  // the browser keeps its original intro screen with just the new knight icon.
  const native = Platform.OS !== 'web';
  // Logo + theme button + bell + "Hi, name" + avatar need about 430 px; on a normal phone (320-420 px wide) only the avatar fits.
  const { width: screenW } = useWindowDimensions();
  const showGreeting = screenW >= 440;
  const compact = native;
  const markSize = height < 700 ? 88 : 112;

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
        subtitle={`vs ${ENGINE_NAME} · ${LEVELS[savedComputerGame.level]?.label ?? ''} · ${savedComputerGame.moves} ${
          savedComputerGame.moves === 1 ? 'move' : 'moves'
        } played`}
        onPress={onResumeComputer}
      />
    ) : null;

  const buttons = (
    <View style={[styles.actions, native && styles.nativeActions]}>
      {resumeCard}

      <Tap
        style={[styles.playButton, compact && styles.playButtonCompact, signedIn && !online && styles.dimmed]}
        hoverStyle={styles.playButtonHover}
        onPress={handlePlay}
        disabled={signedIn && !online}
      >
        {native ? (
          <PieceGlyph flat type="k" color={iconSide} size={24} />
        ) : (
          <Icon name="lightning" color={colors.onAccent} size={18} />
        )}
        <Text style={[styles.playButtonText, compact && styles.playButtonTextCompact]}>
          {signedIn ? 'Play 2-Player' : 'Sign in to Play Online'}
        </Text>
        <Icon name="chevronRight" color={colors.onAccent} size={compact ? 16 : 18} />
      </Tap>
      {playHint && signedIn && <Text style={styles.hint}>{playHint}</Text>}

      <Tap
        style={[styles.computerButton, compact && styles.computerButtonCompact]}
        hoverStyle={styles.computerButtonHover}
        onPress={onPlayComputer}
      >
        {native ? (
          <PieceGlyph flat type="n" color={iconSide} size={24} />
        ) : (
          <Icon name="cpu" color={colors.accentText} size={18} />
        )}
        <Text style={[styles.computerText, compact && styles.computerTextCompact]}>Play with {ENGINE_NAME}</Text>
        <View style={styles.offlineBadge}>
          <Text style={styles.offlineBadgeText}>Works offline</Text>
        </View>
      </Tap>

      {native && onOpenLibrary && (
        <Tap style={styles.historyButton} hoverStyle={styles.historyButtonHover} onPress={onOpenLibrary}>
          <PieceGlyph flat type="b" color={iconSide} size={20} />
          <Text style={styles.historyText}>
            Opening library{unlockedCount > 0 ? ` · ${unlockedCount} unlocked` : ' · learn as you play'}
          </Text>
        </Tap>
      )}

      {/* On phones the History tab already lives in the bottom bar. */}
      {shell && (
        <Tap style={styles.historyButton} hoverStyle={styles.historyButtonHover} onPress={onHistory} pressScale={1}>
          <Icon name="history" color={colors.text} size={16} />
          <Text style={styles.historyText}>Game history & replays</Text>
        </Tap>
      )}
    </View>
  );

  const offlineBanner = !online ? (
    <View style={styles.offlineBanner}>
      <View style={styles.offlineDot} />
      <Text style={styles.offlineBannerText}>You’re offline — playing {ENGINE_NAME} still works.</Text>
    </View>
  ) : null;

  // Desktop: text + buttons on the left, a showcase board on the right.
  if (wide) {
    return (
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.wideScroll} showsVerticalScrollIndicator={false}>
        <View style={styles.wideRow}>
          <View style={styles.wideLeft}>
            {offlineBanner}
            <Text style={styles.eyebrow}>PREMIUM CHESS</Text>
            <Text style={styles.wideTitle}>Your Move.</Text>
            <Text style={styles.wideTagline}>
              Play a friend anywhere in the world, or learn with {ENGINE_NAME}, your chess coach — even with no internet.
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
        <View style={[styles.topBar, native && styles.nativeTopBar]}>
          <View style={styles.brand}>
            <ChessMark size={32} />
            <Text style={styles.brandText} numberOfLines={1}>Chessverse</Text>
          </View>

          <View style={[styles.topRight, !showGreeting && styles.topRightTight]}>
            <ThemeIconButton size={signedIn ? 36 : 34} />
            {onInbox && (
              <Tap style={styles.roundButton} onPress={onInbox} hitSlop={10} accessibilityLabel={pendingChallenges > 0 ? `Challenges, ${pendingChallenges} waiting` : 'Challenges'}>
                <Icon name="bell" size={18} />
                {pendingChallenges > 0 && (
                  <View style={styles.bellBadge}>
                    <Text style={styles.bellBadgeText}>{pendingChallenges > 9 ? '9+' : pendingChallenges}</Text>
                  </View>
                )}
              </Tap>
            )}
            {signedIn ? (
              <Tap
                style={styles.profile}
                onPress={onProfile}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={displayName ? `Your profile, ${displayName}` : 'Your profile'}
              >
                {showGreeting && (
                  <View style={styles.profileText}>
                    <Text style={styles.welcome}>Welcome back</Text>
                    <Text style={styles.name} numberOfLines={1}>
                      {displayName ? `Hi, ${displayName}` : 'Hi'}
                    </Text>
                  </View>
                )}
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initial}</Text>
                </View>
              </Tap>
            ) : (
              <Tap style={styles.signInPill} onPress={onSignIn} hitSlop={10}>
                <Text style={styles.signInText}>Sign in</Text>
              </Tap>
            )}
          </View>
        </View>
      )}

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.flex}
        contentContainerStyle={[styles.hero, native && styles.nativeHero]}
        showsVerticalScrollIndicator={false}
      >
        {offlineBanner}
        {native ? (
          <>
            <View style={[styles.heroIconWrap, { width: markSize + 48, height: markSize + 48, marginBottom: 14 }]}>
              <View style={[styles.heroGlow, { width: markSize + 44, height: markSize + 44, borderRadius: (markSize + 44) / 2 }]} />
              <ChessMark size={markSize} />
            </View>

            <Text style={styles.eyebrowPhone}>PREMIUM CHESS</Text>
            <Text style={[styles.title, styles.nativeTitle]}>Your Move.</Text>
            <Text style={[styles.tagline, styles.nativeTagline]}>
              Challenge a friend or the machine in the world's most timeless game.
            </Text>

            <View style={styles.pieceStrip}>
              {(['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'] as const).map((t, i) => (
                <PieceGlyph flat key={i} type={t} color={iconSide} size={26} />
              ))}
            </View>
          </>
        ) : (
          <>
            <View style={styles.heroIconWrap}>
              <View style={styles.sparkleTopRight}>
                <Icon name="sparkle" color={colors.accentText} size={20} />
              </View>
              <View style={styles.badge}>
                <ChessMark size={84} framed={false} />
              </View>
              <View style={styles.sparkleBottomLeft}>
                <Icon name="sparkle" color={colors.accentText} size={15} />
              </View>
            </View>

            <Text style={styles.title}>Your Move.</Text>
            <Text style={styles.tagline}>Challenge a friend or the machine in the world's most timeless game.</Text>
          </>
        )}

        {buttons}

        {!signedIn && <Text style={styles.guestNote}>Playing as a guest — sign in to play online.</Text>}
        <Text style={styles.footnote}>Premium chess · Built for the love of the game</Text>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  nativeTopBar: { paddingHorizontal: 24 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  brandBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { color: colors.text, fontSize: 18, fontWeight: '800' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 0 },
  topRightTight: { gap: 10 },
  roundButton: {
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
  profile: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  profileText: { alignItems: 'flex-end' },
  welcome: { color: colors.inkText(0.5), fontSize: 11 },
  name: { color: colors.text, fontSize: 13, fontWeight: '700', maxWidth: 110 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  signInPill: { backgroundColor: colors.accent, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9 },
  signInText: { color: colors.onAccent, fontWeight: '800', fontSize: 13 },
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 16 },
  nativeHero: { paddingHorizontal: 32 },
  heroIconWrap: { width: 190, height: 190, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  heroGlow: {
    position: 'absolute',
    width: 156,
    height: 156,
    borderRadius: 78,
    backgroundColor: colors.gold(0.07),
    borderWidth: 1,
    borderColor: colors.gold(0.18),
  },
  eyebrowPhone: { color: colors.accentText, fontSize: 11, fontWeight: '800', letterSpacing: 3, marginBottom: 6 },
  pieceStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, opacity: 0.85, marginBottom: 22 },
  badge: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.ink(0.14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleTopRight: { position: 'absolute', top: 16, right: 10, zIndex: 1 },
  sparkleBottomLeft: { position: 'absolute', bottom: 28, left: 10, zIndex: 1 },
  title: { color: colors.text, fontSize: 36, fontWeight: '800', letterSpacing: 0.5 },
  nativeTitle: { fontSize: 32 },
  tagline: {
    color: colors.inkText(0.6),
    fontSize: 15,
    marginTop: 14,
    marginBottom: 32,
    textAlign: 'center',
    lineHeight: 21,
  },
  nativeTagline: { marginTop: 10, marginBottom: 18, maxWidth: 300 },
  actions: { width: '100%', alignItems: 'center', gap: 14 },
  nativeActions: { maxWidth: 340, gap: 12 },
  playButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    paddingVertical: 17,
    borderRadius: 14,
    gap: 10,
  },
  playButtonCompact: { paddingVertical: 11, borderRadius: 12, gap: 8 },
  playButtonTextCompact: { fontSize: 15 },
  computerButtonCompact: { paddingVertical: 9, borderRadius: 12, gap: 8 },
  computerTextCompact: { fontSize: 14 },
  dimmed: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
  playButtonHover: { backgroundColor: '#E5B352' },
  playButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 17, letterSpacing: 0.5 },
  hint: { color: colors.inkText(0.5), fontSize: 12, marginTop: -6 },
  computerButton: {
    width: '100%',
    borderWidth: 1.5,
    borderColor: colors.gold(0.55),
    backgroundColor: colors.gold(0.08),
    paddingVertical: 15,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  computerButtonHover: { backgroundColor: colors.gold(0.16) },
  computerText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  offlineBadge: {
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  offlineBadgeText: { color: colors.successText, fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  historyButton: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10 },
  historyButtonHover: { backgroundColor: colors.ink(0.06) },
  historyText: { color: colors.inkText(0.65), fontWeight: '700', fontSize: 13 },
  guestNote: { color: colors.inkText(0.5), fontSize: 12, marginTop: 16, textAlign: 'center' },
  footnote: { color: colors.inkText(0.35), fontSize: 12, marginTop: 28, textAlign: 'center' },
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
  offlineBannerText: { color: colors.inkText(0.85), fontSize: 12, fontWeight: '700' },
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
  eyebrow: { color: colors.accentText, fontSize: 12, fontWeight: '800', letterSpacing: 2, marginBottom: 10 },
  wideTitle: { color: colors.text, fontSize: 56, fontWeight: '800', letterSpacing: 0.5 },
  wideTagline: {
    color: colors.inkText(0.62),
    fontSize: 16,
    lineHeight: 24,
    marginTop: 14,
    marginBottom: 32,
  },
}));
