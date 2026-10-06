import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { LEVELS } from '../lib/engine';
import type { GameRow } from '../lib/game';
import { fetchMyGames, fetchProfilesByIds, outcomeFor, type Outcome, type ReplayTarget } from '../lib/history';
import { loadLocalGames, type LocalGame } from '../lib/localGames';
import { Icon } from './Icon';
import { Tap } from './Tap';

type Props = {
  userId?: string;
  myName: string;
  myRating?: number;
  online: boolean;
  /** Omit on a tab root. */
  onBack?: () => void;
  onReplay: (target: ReplayTarget) => void;
};

type Tab = 'online' | 'computer';

const OUTCOME_COLOR: Record<Outcome, string> = {
  won: '#4ADE80',
  lost: '#F87171',
  draw: boardTheme.selected,
};
const OUTCOME_LABEL: Record<Outcome, string> = { won: 'Won', lost: 'Lost', draw: 'Draw' };

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function HistoryScreen({ userId, myName, myRating, online, onBack, onReplay }: Props) {
  const canShowOnline = Boolean(userId);
  const [tab, setTab] = useState<Tab>(canShowOnline && online ? 'online' : 'computer');
  const [onlineGames, setOnlineGames] = useState<GameRow[] | null>(null);
  const [names, setNames] = useState<Record<string, { username: string; rating: number }>>({});
  const [localGames, setLocalGames] = useState<LocalGame[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadLocalGames().then((g) => {
      if (!cancelled) setLocalGames(g);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!userId || !online) return;
    let cancelled = false;
    (async () => {
      const games = await fetchMyGames(userId);
      const profiles = await fetchProfilesByIds(games.flatMap((g) => [g.white_id, g.black_id ?? '']));
      if (cancelled) return;
      setNames(profiles);
      setOnlineGames(games);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, online]);

  function openOnline(game: GameRow) {
    const myColor: 'w' | 'b' = game.white_id === userId ? 'w' : 'b';
    const { outcome, reason } = outcomeFor(game, myColor);
    const white = names[game.white_id];
    const black = game.black_id ? names[game.black_id] : undefined;
    onReplay({
      pgn: game.pgn,
      whiteName: white?.username ?? (myColor === 'w' ? myName : 'Opponent'),
      blackName: black?.username ?? (myColor === 'b' ? myName : 'Opponent'),
      whiteRating: white?.rating,
      blackRating: black?.rating,
      myColor,
      result: game.result,
      summary: `${OUTCOME_LABEL[outcome]} · ${reason}`,
    });
  }

  function openLocal(game: LocalGame) {
    const meName = myName || 'You';
    const comp = `Computer (${LEVELS[game.level]?.label ?? game.level})`;
    const outcome: Outcome =
      game.result === 'draw' ? 'draw' : (game.result === 'white') === (game.playerColor === 'w') ? 'won' : 'lost';
    onReplay({
      pgn: game.pgn,
      whiteName: game.playerColor === 'w' ? meName : comp,
      blackName: game.playerColor === 'b' ? meName : comp,
      myColor: game.playerColor,
      result: game.result,
      summary: `${OUTCOME_LABEL[outcome]} · ${game.reason}`,
    });
  }

  const onlineRows = useMemo(
    () =>
      (onlineGames ?? []).map((game) => {
        const myColor: 'w' | 'b' = game.white_id === userId ? 'w' : 'b';
        const oppId = myColor === 'w' ? game.black_id : game.white_id;
        const { outcome, reason } = outcomeFor(game, myColor);
        return {
          game,
          outcome,
          reason,
          myColor,
          opponent: (oppId && names[oppId]?.username) || 'Opponent',
          opponentRating: oppId ? names[oppId]?.rating : undefined,
        };
      }),
    [onlineGames, names, userId]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {onBack && (
          <Pressable onPress={onBack} hitSlop={12} style={styles.backButton}>
            <Icon name="chevronLeft" size={18} />
          </Pressable>
        )}
        <Text style={styles.title}>Game history</Text>
      </View>

      <View style={styles.tabs}>
        <TabButton label="Online games" active={tab === 'online'} onPress={() => setTab('online')} />
        <TabButton label="vs Computer" active={tab === 'computer'} onPress={() => setTab('computer')} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {tab === 'online' && (
          <>
            {!canShowOnline && <Empty title="Sign in to see online games" body="Your finished online games are saved to your account." />}
            {canShowOnline && !online && (
              <Empty title="You’re offline" body="Online games load when you’re connected. Your games against the computer are on the other tab." />
            )}
            {canShowOnline && online && onlineGames === null && <ActivityIndicator color={boardTheme.selected} style={styles.loader} />}
            {canShowOnline && online && onlineGames !== null && onlineRows.length === 0 && (
              <Empty title="No finished games yet" body="Play a Quick Match or challenge a friend — every move is recorded and shows up here." />
            )}
            {onlineRows.map((row) => (
              <Tap key={row.game.id} style={styles.row} hoverStyle={styles.rowHover} onPress={() => openOnline(row.game)}>
                <View style={[styles.badge, { backgroundColor: OUTCOME_COLOR[row.outcome] }]}>
                  <Text style={styles.badgeText}>{OUTCOME_LABEL[row.outcome][0]}</Text>
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    vs {row.opponent}
                    {row.opponentRating ? ` (${row.opponentRating})` : ''}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {row.reason} · {Math.ceil(row.game.move_count / 2)} moves · {row.myColor === 'w' ? 'White' : 'Black'} · {formatDate(row.game.updated_at)}
                  </Text>
                </View>
                <Icon name="chevronRight" size={16} />
              </Tap>
            ))}
          </>
        )}

        {tab === 'computer' && (
          <>
            {localGames === null && <ActivityIndicator color={boardTheme.selected} style={styles.loader} />}
            {localGames !== null && localGames.length === 0 && (
              <Empty title="No computer games yet" body="Games you finish against the computer are saved on this device, even offline." />
            )}
            {(localGames ?? []).map((game) => {
              const outcome: Outcome =
                game.result === 'draw' ? 'draw' : (game.result === 'white') === (game.playerColor === 'w') ? 'won' : 'lost';
              return (
                <Tap key={game.id} style={styles.row} hoverStyle={styles.rowHover} onPress={() => openLocal(game)}>
                  <View style={[styles.badge, { backgroundColor: OUTCOME_COLOR[outcome] }]}>
                    <Text style={styles.badgeText}>{OUTCOME_LABEL[outcome][0]}</Text>
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      vs Computer ({LEVELS[game.level]?.label ?? game.level})
                    </Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {game.reason} · {game.moves} moves · {game.playerColor === 'w' ? 'White' : 'Black'} · {formatDate(game.playedAt)}
                    </Text>
                  </View>
                  <Icon name="chevronRight" size={16} />
                </Tap>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Tap
      pressScale={1}
      style={[styles.tab, active && styles.tabActive]}
      hoverStyle={active ? undefined : styles.tabHover}
      onPress={onPress}
    >
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Tap>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.empty}>
      <Icon name="history" size={32} color={boardTheme.selected} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8, marginBottom: 16 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: boardTheme.light, fontSize: 22, fontWeight: '800' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: 'rgba(240, 234, 214, 0.06)',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  tabActive: { backgroundColor: boardTheme.selected },
  tabText: { color: boardTheme.light, opacity: 0.7, fontWeight: '700', fontSize: 13 },
  tabTextActive: { color: boardTheme.dark, opacity: 1 },
  scroll: { flex: 1 },
  scrollContent: { gap: 10, paddingBottom: 24 },
  loader: { marginTop: 40 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: boardTheme.surface,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 16,
    padding: 12,
  },
  rowHover: { backgroundColor: '#2A2550' },
  tabHover: { backgroundColor: 'rgba(240, 234, 214, 0.08)' },
  badge: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: boardTheme.dark, fontWeight: '900', fontSize: 15 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: boardTheme.light, fontWeight: '700', fontSize: 15 },
  rowSub: { color: boardTheme.light, opacity: 0.55, fontSize: 12 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { color: boardTheme.light, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  emptyBody: { color: boardTheme.light, opacity: 0.55, fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
