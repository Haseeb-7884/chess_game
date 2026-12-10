import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { edge } from '../constants/theme';
import { LEVELS } from '../lib/engine';
import type { GameRow } from '../lib/game';
import { fetchMyGames, fetchProfilesByIds, outcomeFor, type Outcome, type ReplayTarget } from '../lib/history';
import { loadLocalGames, type LocalGame } from '../lib/localGames';
import { Icon } from './Icon';
import { ResponsiveGrid } from './ResponsiveGrid';
import { Tap } from './Tap';
import { ENGINE_NAME } from '../lib/brand';
import { makeStyles, useTheme } from '../lib/theme';
import { useLayout } from '../lib/useLayout';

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

/** Result badge fills: bright in both themes, with dark letters on top. */
const OUTCOME_COLOR: Record<Outcome, string> = {
  won: '#4ADE80',
  lost: '#F87171',
  draw: '#D9A441',
};
const OUTCOME_LABEL: Record<Outcome, string> = { won: 'Won', lost: 'Lost', draw: 'Draw' };

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function HistoryScreen({ userId, myName, myRating, online, onBack, onReplay }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const { shell } = useLayout();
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
    const comp = `${ENGINE_NAME} (${LEVELS[game.level]?.label ?? game.level})`;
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
    <View style={[styles.container, shell && styles.containerWeb]}>
      <View style={styles.header}>
        {onBack && (
          <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
            <Icon name="chevronLeft" size={18} />
          </Tap>
        )}
        <Text style={styles.title}>Game history</Text>
      </View>

      <View style={[styles.tabs, shell && styles.tabsWeb]} accessibilityRole="tablist">
        <TabButton label="Online games" active={tab === 'online'} onPress={() => setTab('online')} />
        <TabButton label={`vs ${ENGINE_NAME}`} active={tab === 'computer'} onPress={() => setTab('computer')} />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {tab === 'online' && (
          <>
            {!canShowOnline && <Empty title="Sign in to see online games" body="Your finished online games are saved to your account." />}
            {canShowOnline && !online && (
              <Empty title="You’re offline" body="Online games load when you’re connected. Your games against Zeno are on the other tab." />
            )}
            {canShowOnline && online && onlineGames === null && <ActivityIndicator color={colors.accentText} style={styles.loader} />}
            {canShowOnline && online && onlineGames !== null && onlineRows.length === 0 && (
              <Empty title="No finished games yet" body="Play a Quick Match or challenge a friend — every move is recorded and shows up here." />
            )}
            {onlineRows.length > 0 && (
              <ResponsiveGrid minItemWidth={340} maxColumns={2} gap={10}>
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
              </ResponsiveGrid>
            )}
          </>
        )}

        {tab === 'computer' && (
          <>
            {localGames === null && <ActivityIndicator color={colors.accentText} style={styles.loader} />}
            {localGames !== null && localGames.length === 0 && (
              <Empty title={`No games with ${ENGINE_NAME} yet`} body={`Games you finish against ${ENGINE_NAME} are saved on this device, even offline.`} />
            )}
            {(localGames ?? []).length > 0 && (
              <ResponsiveGrid minItemWidth={340} maxColumns={2} gap={10}>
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
                      vs {ENGINE_NAME} ({LEVELS[game.level]?.label ?? game.level})
                    </Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {game.reason} · {game.moves} moves · {game.playerColor === 'w' ? 'White' : 'Black'} · {formatDate(game.playedAt)}
                    </Text>
                  </View>
                  <Icon name="chevronRight" size={16} />
                </Tap>
              );
            })}
              </ResponsiveGrid>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Tap
      pressScale={1}
      style={[styles.tab, active && styles.tabActive]}
      hoverStyle={active ? undefined : styles.tabHover}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      aria-selected={active}
    >
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Tap>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <Icon name="history" size={32} color={colors.accentText} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: edge.tight },
  containerWeb: { maxWidth: 1120 },
  tabsWeb: { alignSelf: 'flex-start', width: 420 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8, marginBottom: 16 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.ink(0.06),
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  tabActive: { backgroundColor: colors.accent },
  tabText: { color: colors.inkText(0.7), fontWeight: '700', fontSize: 13 },
  tabTextActive: { color: colors.onAccent, opacity: 1 },
  scroll: { flex: 1 },
  scrollContent: { gap: 10, paddingBottom: 24 },
  loader: { marginTop: 40 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 12,
  },
  rowHover: { backgroundColor: colors.surfaceAlt },
  tabHover: { backgroundColor: colors.ink(0.08) },
  badge: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.onAccent, fontWeight: '900', fontSize: 15 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  rowSub: { color: colors.inkText(0.55), fontSize: 12 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { color: colors.text, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  emptyBody: { color: colors.inkText(0.55), fontSize: 13, textAlign: 'center', lineHeight: 19 },
}));
