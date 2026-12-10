import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { boardTheme, edge } from '../constants/theme';
import { fetchGame, findOrCreateQuickMatch, subscribeToGame, type GameRow } from '../lib/game';
import { describeTimeControl, toMs, type TimeControl } from '../lib/timeControls';
import { useAppActive } from '../lib/useAppState';
import { Icon } from './Icon';
import { TimeControlPicker } from './TimeControlPicker';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';
import { useFormLayout, useLayout } from '../lib/useLayout';

type Props = {
  onBack: () => void;
  userId?: string;
  timeControl: TimeControl;
  onTimeControlChange: (tc: TimeControl) => void;
  onGameReady: (gameId: string, color: 'w' | 'b') => void;
};

// Realtime delivers a match instantly when it's working, but matching doesn't rely on
// it: every POLL_MS we also directly re-fetch whichever room we're waiting in, so a
// match is never missed even if a realtime push is dropped or delayed. The same call
// doubles as a heartbeat that tells the server this room still has someone waiting in it.
const POLL_MS = 3000;

export function QuickMatchScreen({ onBack, userId, timeControl, onTimeControlChange, onGameReady }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const form = useFormLayout();
  const { wide } = useLayout();
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const readyRef = useRef(false);
  const appActive = useAppActive();
  const { timeControlMs, incrementMs, delayMs } = toMs(timeControl);

  useEffect(() => {
    // Searching only runs while the app is in the foreground (no polling while in another app / on a call).
    if (!userId || !searching || !appActive) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let myGameId: string | null = null;

    function fire(game: GameRow) {
      if (readyRef.current || cancelled) return;
      readyRef.current = true;
      onGameReady(game.id, game.white_id === userId ? 'w' : 'b');
    }

    async function tick() {
      if (cancelled || readyRef.current) return;

      // If I already opened a room, check directly whether someone has since joined it
      // - this does not depend on realtime at all.
      if (myGameId) {
        const mine = await fetchGame(myGameId);
        if (cancelled || readyRef.current) return;
        if (mine && mine.status === 'active' && mine.black_id) {
          fire(mine);
          return;
        }
      }

      try {
        const game = await findOrCreateQuickMatch(timeControlMs, incrementMs, delayMs);
        if (cancelled || readyRef.current) return;
        if (game.status === 'active' && game.black_id) {
          fire(game);
          return;
        }
        if (game.id !== myGameId) {
          myGameId = game.id;
          unsubscribe?.();
          unsubscribe = subscribeToGame(game.id, (updated) => {
            if (updated.status === 'active' && updated.black_id) fire(updated);
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not find a match.');
          setSearching(false);
        }
      }
    }

    tick();
    pollTimer = setInterval(tick, POLL_MS);

    return () => {
      cancelled = true;
      unsubscribe?.();
      if (pollTimer) clearInterval(pollTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, searching, appActive]);

  function handleBack() {
    if (searching) {
      setSearching(false);
    } else {
      onBack();
    }
  }

  return (
    <View style={[styles.container, wide ? styles.containerWide : form.column]}>
      <View style={styles.header}>
        <Tap onPress={handleBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
          <Icon name="chevronLeft" size={18} />
        </Tap>
        <Text style={styles.title}>Quick Match</Text>
      </View>

      {!userId ? (
        <View style={styles.center}>
          <Text style={styles.waitingText}>Sign in to get matched with an opponent.</Text>
        </View>
      ) : searching ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentText} size="large" />
          <Text style={styles.waitingText}>Searching for an opponent…</Text>
          <View style={styles.searchPill}>
            <Icon name="clock" color={colors.accentText} size={14} />
            <Text style={styles.searchPillText}>{describeTimeControl(timeControlMs, incrementMs, delayMs)}</Text>
          </View>
          <Tap style={styles.cancelButton} onPress={() => setSearching(false)}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Tap>
        </View>
      ) : wide ? (
        <ScrollView keyboardShouldPersistTaps="handled" style={[styles.scroll, form.hug]} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.wideRow}>
            <View style={styles.wideLeft}>
              <Text style={styles.intro}>Pick a time control. You'll be matched with another member who picked the same one.</Text>
              <View style={styles.pickerGap}>
                <TimeControlPicker value={timeControl} onChange={onTimeControlChange} />
              </View>
            </View>
            <View style={styles.wideRight}>
              <View style={styles.sideCard}>
                <Text style={styles.sideLabel}>Your match</Text>
                <Text style={styles.sideTitle}>{describeTimeControl(timeControlMs, incrementMs, delayMs)}</Text>
                <Text style={styles.sideText}>We look for another member who is waiting for the same time control.</Text>
                {error && <Text style={[styles.errorText, styles.sideError]}>{error}</Text>}
                <Tap
                  style={[styles.findButton, styles.findButtonWide]}
                  onPress={() => {
                    setError(null);
                    readyRef.current = false;
                    setSearching(true);
                  }}
                >
                  <Icon name="lightning" color={colors.onAccent} size={18} />
                  <Text style={styles.findButtonText}>Find Opponent</Text>
                </Tap>
              </View>
            </View>
          </View>
        </ScrollView>
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="handled" style={[styles.scroll, form.hug]} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <Text style={styles.intro}>
              Pick a time control. You'll be matched with another member who picked the same one.
            </Text>
            <TimeControlPicker value={timeControl} onChange={onTimeControlChange} />
            {error && <Text style={styles.errorText}>{error}</Text>}
          </ScrollView>

          <Tap
            style={styles.findButton}
            onPress={() => {
              setError(null);
              readyRef.current = false;
              setSearching(true);
            }}
          >
            <Icon name="lightning" color={colors.onAccent} size={18} />
            <Text style={styles.findButtonText}>Find Opponent</Text>
          </Tap>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1, paddingHorizontal: edge.screen, paddingTop: 8 },
  containerWide: { width: '100%', maxWidth: 1040, alignSelf: 'center' },
  wideRow: { flexDirection: 'row', gap: 32, alignItems: 'flex-start' },
  wideLeft: { flex: 1, minWidth: 0 },
  wideRight: { width: 360, flexShrink: 0 },
  pickerGap: { marginTop: 16 },
  sideCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 22, gap: 8 },
  sideLabel: { color: colors.inkText(0.5), fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  sideTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  sideText: { color: colors.inkText(0.6), fontSize: 13, lineHeight: 19 },
  sideError: { textAlign: 'left' },
  findButtonWide: { marginTop: 14, marginBottom: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 21, fontWeight: '800' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 16, gap: 16 },
  intro: { color: colors.inkText(0.6), fontSize: 14, lineHeight: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 20 },
  waitingText: { color: colors.inkText(0.6), fontSize: 15, textAlign: 'center' },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.gold(0.14),
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  searchPillText: { color: colors.accentText, fontWeight: '800', fontSize: 13 },
  errorText: { color: boardTheme.legalCaptureRing, fontSize: 14, textAlign: 'center' },
  cancelButton: {
    borderWidth: 1.5,
    borderColor: colors.ink(0.18),
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 10,
    marginTop: 8,
  },
  cancelText: { color: colors.text, fontWeight: '700' },
  findButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.accent,
    paddingVertical: 17,
    borderRadius: 14,
    marginBottom: 12,
  },
  findButtonPressed: { opacity: 0.85 },
  findButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 17, letterSpacing: 0.5 },
}));
