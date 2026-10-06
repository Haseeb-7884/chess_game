import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { cancelChallenge, declineChallenge, joinGame, type GameRow } from '../lib/game';
import { describeTimeControl } from '../lib/timeControls';
import type { ChallengeInbox } from '../lib/useChallenges';
import { Icon } from './Icon';

type Props = {
  onBack: () => void;
  userId?: string;
  inbox: ChallengeInbox;
  onGameReady: (gameId: string, color: 'w' | 'b') => void;
};

export function InboxScreen({ onBack, userId, inbox, onGameReady }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(id: string, action: () => Promise<void>, fallback: string) {
    setBusyId(id);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback);
      inbox.refresh();
    } finally {
      setBusyId(null);
    }
  }

  function accept(game: GameRow) {
    if (!userId) return;
    run(
      game.id,
      async () => {
        const started = await joinGame(game.room_code);
        onGameReady(started.id, started.white_id === userId ? 'w' : 'b');
      },
      'Could not accept that challenge.'
    );
  }

  function decline(game: GameRow) {
    run(
      game.id,
      async () => {
        await declineChallenge(game.id);
        await inbox.refresh();
      },
      'Could not decline that challenge.'
    );
  }

  function cancel(game: GameRow) {
    run(
      game.id,
      async () => {
        await cancelChallenge(game.id);
        await inbox.refresh();
      },
      'Could not cancel that challenge.'
    );
  }

  const empty = inbox.incoming.length === 0 && inbox.sent.length === 0;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={12} style={styles.backButton}>
          <Icon name="chevronLeft" size={18} />
        </Pressable>
        <View style={styles.titleBadge}>
          <Icon name="bell" color={boardTheme.selected} size={16} />
        </View>
        <Text style={styles.title}>Challenges</Text>
      </View>

      {!userId ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>Sign in to see your challenges.</Text>
        </View>
      ) : empty ? (
        <View style={styles.center}>
          <Icon name="handshake" size={40} color={boardTheme.selected} />
          <Text style={styles.emptyTitle}>No pending challenges</Text>
          <Text style={styles.emptyText}>
            When a friend challenges you, it shows up here. Challenges you send wait here until they’re accepted.
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {inbox.incoming.length > 0 && (
            <>
              <Text style={styles.sectionLabel}>Received ({inbox.incoming.length})</Text>
              <View style={styles.list}>
                {inbox.incoming.map((g) => {
                  const challenger = inbox.profiles[g.white_id];
                  const name = challenger?.username ?? 'A member';
                  const busy = busyId === g.id;
                  return (
                    <View key={g.id} style={styles.row}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{name.trim().charAt(0).toUpperCase() || '?'}</Text>
                      </View>
                      <View style={styles.info}>
                        <Text style={styles.name}>{name}</Text>
                        <Text style={styles.meta}>
                          {describeTimeControl(g.time_control_ms, g.increment_ms)}
                          {challenger ? ` · Rating ${challenger.rating}` : ''}
                        </Text>
                      </View>
                      <Pressable
                        style={[styles.declineButton, busy && styles.disabled]}
                        onPress={() => decline(g)}
                        disabled={busy}
                        hitSlop={6}
                      >
                        <Icon name="close" size={14} />
                      </Pressable>
                      <Pressable
                        style={[styles.acceptButton, busy && styles.disabled]}
                        onPress={() => accept(g)}
                        disabled={busy}
                        hitSlop={6}
                      >
                        {busy ? (
                          <ActivityIndicator color={boardTheme.dark} size="small" />
                        ) : (
                          <Text style={styles.acceptText}>Accept</Text>
                        )}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </>
          )}

          {inbox.sent.length > 0 && (
            <>
              <Text style={styles.sectionLabel}>Sent ({inbox.sent.length})</Text>
              <View style={styles.list}>
                {inbox.sent.map((g) => {
                  const invitee = g.invited_id ? inbox.profiles[g.invited_id] : null;
                  const name = invitee?.username ?? 'A member';
                  const busy = busyId === g.id;
                  return (
                    <View key={g.id} style={styles.row}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{name.trim().charAt(0).toUpperCase() || '?'}</Text>
                      </View>
                      <View style={styles.info}>
                        <Text style={styles.name}>{name}</Text>
                        <Text style={styles.meta}>
                          Waiting · {describeTimeControl(g.time_control_ms, g.increment_ms)}
                        </Text>
                      </View>
                      <Pressable
                        style={[styles.cancelButton, busy && styles.disabled]}
                        onPress={() => cancel(g)}
                        disabled={busy}
                        hitSlop={6}
                      >
                        {busy ? (
                          <ActivityIndicator color={boardTheme.light} size="small" />
                        ) : (
                          <Text style={styles.cancelText}>Cancel</Text>
                        )}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </>
          )}

          {error && <Text style={styles.errorText}>{error}</Text>}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(217, 164, 65, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: boardTheme.light, fontSize: 20, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  emptyTitle: { color: boardTheme.light, fontSize: 17, fontWeight: '800' },
  emptyText: { color: boardTheme.light, opacity: 0.55, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 16 },
  sectionLabel: {
    color: boardTheme.light,
    opacity: 0.5,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 10,
    marginTop: 4,
  },
  list: { gap: 10, marginBottom: 20 },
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
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: boardTheme.selected,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(240, 234, 214, 0.15)',
  },
  avatarText: { color: boardTheme.dark, fontWeight: '800', fontSize: 15 },
  info: { flex: 1 },
  name: { color: boardTheme.light, fontSize: 15, fontWeight: '700' },
  meta: { color: boardTheme.light, opacity: 0.5, fontSize: 12, marginTop: 2 },
  declineButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptButton: {
    backgroundColor: boardTheme.selected,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    minWidth: 72,
    alignItems: 'center',
  },
  acceptText: { color: boardTheme.dark, fontWeight: '800', fontSize: 12 },
  cancelButton: {
    borderWidth: 1.5,
    borderColor: 'rgba(240, 234, 214, 0.18)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minWidth: 72,
    alignItems: 'center',
  },
  cancelText: { color: boardTheme.light, fontWeight: '700', fontSize: 12 },
  disabled: { opacity: 0.5 },
  errorText: { color: boardTheme.legalCaptureRing, fontSize: 12, textAlign: 'center', marginTop: 4 },
});
