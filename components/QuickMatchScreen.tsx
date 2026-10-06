import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { fetchGame, findOrCreateQuickMatch, subscribeToGame, type GameRow } from '../lib/game';
import { describeTimeControl, toMs, type TimeControl } from '../lib/timeControls';
import { useAppActive } from '../lib/useAppState';
import { Icon } from './Icon';
import { TimeControlPicker } from './TimeControlPicker';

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
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const readyRef = useRef(false);
  const appActive = useAppActive();
  const { timeControlMs, incrementMs } = toMs(timeControl);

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
        const game = await findOrCreateQuickMatch(timeControlMs, incrementMs);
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
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={handleBack} hitSlop={12} style={styles.backButton}>
          <Icon name="chevronLeft" size={18} />
        </Pressable>
        <Text style={styles.title}>Quick Match</Text>
      </View>

      {!userId ? (
        <View style={styles.center}>
          <Text style={styles.waitingText}>Sign in to get matched with an opponent.</Text>
        </View>
      ) : searching ? (
        <View style={styles.center}>
          <ActivityIndicator color={boardTheme.selected} size="large" />
          <Text style={styles.waitingText}>Searching for an opponent…</Text>
          <View style={styles.searchPill}>
            <Icon name="clock" color={boardTheme.selected} size={14} />
            <Text style={styles.searchPillText}>{describeTimeControl(timeControlMs, incrementMs)}</Text>
          </View>
          <Pressable style={styles.cancelButton} onPress={() => setSearching(false)}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <Text style={styles.intro}>
              Pick a time control. You'll be matched with another member who picked the same one.
            </Text>
            <TimeControlPicker value={timeControl} onChange={onTimeControlChange} />
            {error && <Text style={styles.errorText}>{error}</Text>}
          </ScrollView>

          <Pressable
            style={({ pressed }) => [styles.findButton, pressed && styles.findButtonPressed]}
            onPress={() => {
              setError(null);
              readyRef.current = false;
              setSearching(true);
            }}
          >
            <Icon name="lightning" color={boardTheme.dark} size={18} />
            <Text style={styles.findButtonText}>Find Opponent</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: boardTheme.light, fontSize: 21, fontWeight: '800' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 16, gap: 16 },
  intro: { color: boardTheme.light, opacity: 0.6, fontSize: 14, lineHeight: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 20 },
  waitingText: { color: boardTheme.light, opacity: 0.6, fontSize: 15, textAlign: 'center' },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(217, 164, 65, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  searchPillText: { color: boardTheme.selected, fontWeight: '800', fontSize: 13 },
  errorText: { color: boardTheme.legalCaptureRing, fontSize: 14, textAlign: 'center' },
  cancelButton: {
    borderWidth: 1.5,
    borderColor: 'rgba(240, 234, 214, 0.18)',
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 10,
    marginTop: 8,
  },
  cancelText: { color: boardTheme.light, fontWeight: '700' },
  findButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: boardTheme.selected,
    paddingVertical: 17,
    borderRadius: 14,
    marginBottom: 12,
  },
  findButtonPressed: { opacity: 0.85 },
  findButtonText: { color: boardTheme.dark, fontWeight: '800', fontSize: 17, letterSpacing: 0.5 },
});
