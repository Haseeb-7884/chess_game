import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { edge } from '../constants/theme';
import { LEVELS, LEVEL_ORDER, type EngineLevel } from '../lib/engine';
import type { InProgressGame } from '../lib/localGames';
import { useFormLayout, useLayout } from '../lib/useLayout';
import { Icon } from './Icon';
import { ResponsiveGrid } from './ResponsiveGrid';
import { ResumeCard } from './ResumeCard';
import { Tap } from './Tap';
import { ENGINE_NAME } from '../lib/brand';
import { makeStyles, useTheme } from '../lib/theme';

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
  const colors = useTheme();
  const styles = useStyles();
  const [level, setLevel] = useState<EngineLevel>('medium');
  const [colorChoice, setColorChoice] = useState<ColorChoice>('random');
  const { shell, column } = useFormLayout();
  const { wide } = useLayout();

  function start() {
    const color = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    onStart({ level, color });
  }

  const levelCards = LEVEL_ORDER.map((key) => {
    const cfg = LEVELS[key];
    const active = key === level;
    return (
      <Tap
        key={key}
        style={[styles.levelCard, wide && styles.levelCardWide, active && styles.levelCardActive]}
        hoverStyle={active ? undefined : styles.levelCardHover}
        onPress={() => setLevel(key)}
      >
        <View style={[styles.radio, active && styles.radioActive]}>{active && <View style={styles.radioDot} />}</View>
        <View style={styles.levelText}>
          <Text style={[styles.levelName, wide && styles.levelNameWide]}>{cfg.label}</Text>
          <Text style={[styles.levelBlurb, wide && styles.levelBlurbWide]}>{cfg.blurb}</Text>
        </View>
      </Tap>
    );
  });

  const colorOptions: Array<[ColorChoice, string]> = [
    ['w', 'White'],
    ['random', 'Random'],
    ['b', 'Black'],
  ];
  const colorSegment = (
    <View style={styles.segment}>
      {colorOptions.map(([key, label]) => (
        <Tap
          key={key}
          pressScale={1}
          style={[styles.segmentItem, colorChoice === key && styles.segmentItemActive]}
          hoverStyle={colorChoice === key ? undefined : styles.segmentItemHover}
          onPress={() => setColorChoice(key)}
          hitSlop={{ top: 4, bottom: 4 }}
          accessibilityRole="radio"
          accessibilityState={{ checked: colorChoice === key }}
          aria-checked={colorChoice === key}
        >
          <Text style={[styles.segmentText, colorChoice === key && styles.segmentTextActive]}>{label}</Text>
        </Tap>
      ))}
    </View>
  );

  const offlinePill = (
    <View style={styles.offlinePill}>
      <View style={[styles.dot, online ? styles.dotOnline : styles.dotOffline]} />
      <Text style={styles.offlineText}>
        {online ? `${ENGINE_NAME} runs on your device — works without internet too` : 'You’re offline — this still works fully'}
      </Text>
    </View>
  );

  const resume =
    savedGame && onResume ? (
      <View style={styles.resumeWrap}>
        <ResumeCard
          title="Resume your game"
          subtitle={`vs ${ENGINE_NAME} · ${LEVELS[savedGame.level]?.label ?? ''} · ${savedGame.moves} ${
            savedGame.moves === 1 ? 'move' : 'moves'
          } played`}
          onPress={onResume}
        />
        <Text style={styles.resumeHint}>Starting a new game below replaces it.</Text>
      </View>
    ) : null;

  const startButton = (
    <Tap style={[styles.startButton, wide && styles.startButtonWide]} hoverStyle={styles.startHover} onPress={start}>
      <Icon name="lightning" color={colors.onAccent} size={18} />
      <Text style={styles.startText}>Start Game</Text>
    </Tap>
  );

  const header = (
    <View style={styles.header}>
      <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
        <Icon name="chevronLeft" size={18} />
      </Tap>
      <View style={styles.titleBadge}>
        <Icon name="cpu" color={colors.accentText} size={16} />
      </View>
      <Text style={styles.title}>Play with {ENGINE_NAME}</Text>
    </View>
  );

  // Large browser windows: the strength cards form a 2 x 2 grid on the left and everything about the game itself (who you
  // play, the summary and the Start button) sits in one card on the right, so nothing is squeezed into a narrow column.
  if (wide) {
    const colorWord = colorChoice === 'random' ? 'a random side' : colorChoice === 'w' ? 'White' : 'Black';
    return (
      <View style={[styles.container, styles.containerWide]}>
        {header}
        <ScrollView keyboardShouldPersistTaps="handled" style={[styles.scroll, styles.scrollShell]} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {offlinePill}
          {resume}
          <View style={styles.wideRow}>
            <View style={styles.wideLeft}>
              <Text style={[styles.sectionLabel, styles.sectionLabelFirst]}>{ENGINE_NAME}’s strength</Text>
              <ResponsiveGrid minItemWidth={250} maxColumns={2} gap={14}>
                {levelCards}
              </ResponsiveGrid>
            </View>
            <View style={styles.wideRight}>
              <View style={styles.sideCard}>
                <Text style={[styles.sectionLabel, styles.sectionLabelFirst]}>Play as</Text>
                {colorSegment}
                <View style={styles.summary}>
                  <Text style={styles.summaryTitle}>
                    {ENGINE_NAME} · {LEVELS[level].label}
                  </Text>
                  <Text style={styles.summaryText}>You play {colorWord}. {LEVELS[level].blurb}.</Text>
                </View>
                {startButton}
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.container, column]}>
      {header}

      <ScrollView keyboardShouldPersistTaps="handled" style={[styles.scroll, shell && styles.scrollShell]} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {offlinePill}
        {resume}

        <Text style={styles.sectionLabel}>{ENGINE_NAME}’s strength</Text>
        <View style={styles.levelList}>{levelCards}</View>

        <Text style={styles.sectionLabel}>Play as</Text>
        {colorSegment}
      </ScrollView>

      {startButton}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1, paddingHorizontal: edge.screen, paddingTop: 8 },
  containerWide: { width: '100%', maxWidth: 1040, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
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
  resumeWrap: { marginTop: 12, gap: 6 },
  resumeHint: { color: colors.inkText(0.45), fontSize: 11, textAlign: 'center' },
  scroll: { flex: 1 },
  // On a desktop browser the Start button follows the options instead of sitting at the window's bottom edge.
  scrollShell: { flexGrow: 0, flexBasis: 'auto' },
  scrollContent: { paddingBottom: 28 },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    backgroundColor: colors.ink(0.06),
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: '#2F9E44' },
  dotOffline: { backgroundColor: colors.accent },
  offlineText: { color: colors.inkText(0.75), fontSize: 12, fontWeight: '600' },
  sectionLabel: {
    color: colors.inkText(0.5),
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 10,
    marginTop: 18,
  },
  sectionLabelFirst: { marginTop: 0 },
  wideRow: { flexDirection: 'row', gap: 32, alignItems: 'flex-start', marginTop: 22 },
  wideLeft: { flex: 1, minWidth: 0 },
  wideRight: { width: 360, flexShrink: 0 },
  sideCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 22,
  },
  summary: { marginTop: 22, paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.border, gap: 4 },
  summaryTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  summaryText: { color: colors.inkText(0.6), fontSize: 13, lineHeight: 19 },
  levelList: { gap: 10 },
  levelCardWide: { padding: 20, borderRadius: 18 },
  levelNameWide: { fontSize: 18 },
  levelBlurbWide: { fontSize: 13.5, lineHeight: 19 },
  startButtonWide: { marginTop: 20, marginBottom: 0 },
  levelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
  },
  levelCardHover: { backgroundColor: colors.surfaceAlt },
  levelCardActive: { borderColor: colors.accent },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.ink(0.3),
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  levelText: { flex: 1 },
  levelName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  levelBlurb: { color: colors.inkText(0.55), fontSize: 12, marginTop: 2 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.ink(0.06),
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segmentItem: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  segmentItemHover: { backgroundColor: colors.ink(0.08) },
  segmentItemActive: { backgroundColor: colors.accent },
  segmentText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  segmentTextActive: { color: colors.onAccent, fontWeight: '800' },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.accent,
    paddingVertical: 17,
    borderRadius: 14,
    marginTop: 4,
    marginBottom: 12,
  },
  startHover: { backgroundColor: '#E5B352' },
  startText: { color: colors.onAccent, fontWeight: '800', fontSize: 17, letterSpacing: 0.5 },
}));
