import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { LEVELS, LEVEL_ORDER, type EngineLevel } from '../lib/engine';
import type { InProgressGame } from '../lib/localGames';
import { useLayout } from '../lib/useLayout';
import { Icon } from './Icon';
import { ResumeCard } from './ResumeCard';
import { Tap } from './Tap';

export type ComputerConfig = { level: EngineLevel; color: 'w' | 'b' };

type Props = {
  onBack: () => void;
  onStart: (config: ComputerConfig) => void;
  online: boolean;
  /** An unfinished game saved on this device, offered above the new-game options. */
  savedGame?: InProgressGame | null;
  onResume?: () => void;
};

type ColorChoice = 'w' | 'random' | 'b';

export function ComputerSetupScreen({ onBack, onStart, online, savedGame, onResume }: Props) {
  const [level, setLevel] = useState<EngineLevel>('medium');
  const [colorChoice, setColorChoice] = useState<ColorChoice>('random');
  const { shell } = useLayout();

  function start() {
    const color = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    onStart({ level, color });
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={12} style={styles.backButton}>
          <Icon name="chevronLeft" size={18} />
        </Pressable>
        <View style={styles.titleBadge}>
          <Icon name="cpu" color={boardTheme.selected} size={16} />
        </View>
        <Text style={styles.title}>Play vs Computer</Text>
      </View>

      <ScrollView style={[styles.scroll, shell && styles.scrollShell]} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.offlinePill}>
          <View style={[styles.dot, online ? styles.dotOnline : styles.dotOffline]} />
          <Text style={styles.offlineText}>
            {online ? 'Runs on your device — works without internet too' : 'You’re offline — this still works fully'}
          </Text>
        </View>

        {savedGame && onResume && (
          <View style={styles.resumeWrap}>
            <ResumeCard
              title="Resume your game"
              subtitle={`vs Computer · ${LEVELS[savedGame.level]?.label ?? ''} · ${savedGame.moves} ${
                savedGame.moves === 1 ? 'move' : 'moves'
              } played`}
              onPress={onResume}
            />
            <Text style={styles.resumeHint}>Starting a new game below replaces it.</Text>
          </View>
        )}

        <Text style={styles.sectionLabel}>Difficulty</Text>
        <View style={styles.levelList}>
          {LEVEL_ORDER.map((key) => {
            const cfg = LEVELS[key];
            const active = key === level;
            return (
              <Tap
                key={key}
                style={[styles.levelCard, active && styles.levelCardActive]}
                hoverStyle={active ? undefined : styles.levelCardHover}
                onPress={() => setLevel(key)}
              >
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active && <View style={styles.radioDot} />}
                </View>
                <View style={styles.levelText}>
                  <Text style={styles.levelName}>{cfg.label}</Text>
                  <Text style={styles.levelBlurb}>{cfg.blurb}</Text>
                </View>
              </Tap>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Play as</Text>
        <View style={styles.segment}>
          {(
            [
              ['w', 'White'],
              ['random', 'Random'],
              ['b', 'Black'],
            ] as Array<[ColorChoice, string]>
          ).map(([key, label]) => (
            <Tap
              key={key}
              pressScale={1}
              style={[styles.segmentItem, colorChoice === key && styles.segmentItemActive]}
              hoverStyle={colorChoice === key ? undefined : styles.segmentItemHover}
              onPress={() => setColorChoice(key)}
            >
              <Text style={[styles.segmentText, colorChoice === key && styles.segmentTextActive]}>{label}</Text>
            </Tap>
          ))}
        </View>
      </ScrollView>

      <Tap style={styles.startButton} hoverStyle={styles.startHover} onPress={start}>
        <Icon name="lightning" color={boardTheme.dark} size={18} />
        <Text style={styles.startText}>Start Game</Text>
      </Tap>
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
  resumeWrap: { marginTop: 12, gap: 6 },
  resumeHint: { color: boardTheme.light, opacity: 0.45, fontSize: 11, textAlign: 'center' },
  scroll: { flex: 1 },
  // On a desktop browser the Start button follows the options instead of sitting at the window's bottom edge.
  scrollShell: { flexGrow: 0, flexBasis: 'auto' },
  scrollContent: { paddingBottom: 16 },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(240, 234, 214, 0.06)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: '#2F9E44' },
  dotOffline: { backgroundColor: boardTheme.selected },
  offlineText: { color: boardTheme.light, opacity: 0.75, fontSize: 12, fontWeight: '600' },
  sectionLabel: {
    color: boardTheme.light,
    opacity: 0.5,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 10,
    marginTop: 18,
  },
  levelList: { gap: 10 },
  levelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: boardTheme.surface,
    borderWidth: 1.5,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 16,
    padding: 14,
  },
  levelCardHover: { backgroundColor: '#2A2550' },
  levelCardActive: { borderColor: boardTheme.selected },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'rgba(240, 234, 214, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: boardTheme.selected },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: boardTheme.selected },
  levelText: { flex: 1 },
  levelName: { color: boardTheme.light, fontSize: 16, fontWeight: '800' },
  levelBlurb: { color: boardTheme.light, opacity: 0.55, fontSize: 12, marginTop: 2 },
  segment: {
    flexDirection: 'row',
    backgroundColor: 'rgba(240, 234, 214, 0.06)',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segmentItem: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  segmentItemHover: { backgroundColor: 'rgba(240, 234, 214, 0.08)' },
  segmentItemActive: { backgroundColor: boardTheme.selected },
  segmentText: { color: boardTheme.light, fontWeight: '700', fontSize: 14 },
  segmentTextActive: { color: boardTheme.dark, fontWeight: '800' },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: boardTheme.selected,
    paddingVertical: 17,
    borderRadius: 14,
    marginBottom: 12,
  },
  startHover: { backgroundColor: '#E5B352' },
  startText: { color: boardTheme.dark, fontWeight: '800', fontSize: 17, letterSpacing: 0.5 },
});
