import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { edge } from '../constants/theme';
import { useDiscoveries } from '../lib/discoveries';
import { OPENINGS, OPENING_COUNT, FORMATION_COUNT, type Lesson } from '../lib/openings';
import { Icon } from './Icon';
import { LessonView } from './LessonView';
import { PieceGlyph } from './PieceGlyph';
import { ResponsiveGrid } from './ResponsiveGrid';
import { Tap } from './Tap';
import { ENGINE_NAME } from '../lib/brand';
import { makeStyles, useIconSide } from '../lib/theme';
import { useLayout } from '../lib/useLayout';

type Props = {
  onBack?: () => void;
  onPlayComputer: () => void;
};

const FAMILIES = Array.from(new Set(OPENINGS.filter((l) => !l.minor).map((l) => l.family)));

/** The opening & formation library: everything found while playing the computer, plus what is still hidden. */
export function LearnScreen({ onBack, onPlayComputer }: Props) {
  const styles = useStyles();
  const iconSide = useIconSide();
  const { shell } = useLayout();
  const { discovered, unlockedCount } = useDiscoveries();
  const [open, setOpen] = useState<Lesson | null>(null);
  const formationsFound = OPENINGS.filter((l) => l.kind === 'formation' && discovered[l.id]).length;
  const openingsFound = unlockedCount - formationsFound;

  if (open) return <LessonView lesson={open} onClose={() => setOpen(null)} />;

  return (
    <View style={[styles.container, shell && styles.containerWeb]}>
      <View style={styles.header}>
        {onBack && (
          <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
            <Icon name="chevronLeft" size={18} />
          </Tap>
        )}
        <Text style={styles.title}>Opening Library</Text>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.summary, shell && styles.readable]}>
          <View style={styles.summaryIcon}>
            <PieceGlyph flat type="b" color={iconSide} size={34} />
          </View>
          <View style={styles.summaryText}>
            <Text style={styles.summaryTitle}>
              {openingsFound} of {OPENING_COUNT} openings · {formationsFound} of {FORMATION_COUNT} formations
            </Text>
            <Text style={styles.summaryDesc}>
              Play with {ENGINE_NAME} and the app spots the openings and formations you use, then shows you how they work.
            </Text>
          </View>
        </View>

        <Tap style={[styles.playButton, shell && styles.playButtonWeb]} hoverStyle={styles.playButtonHover} onPress={onPlayComputer}>
          <PieceGlyph flat type="n" color={iconSide} size={22} />
          <Text style={styles.playText}>Play with {ENGINE_NAME} to discover more</Text>
        </Tap>

        {[...FAMILIES, 'Formations'].map((family) => {
          const items = OPENINGS.filter((l) => l.family === family && !l.minor);
          if (items.length === 0) return null;
          return (
            <View key={family} style={styles.section}>
              <Text style={styles.sectionTitle}>{family.toUpperCase()}</Text>
              <ResponsiveGrid minItemWidth={300} gap={8}>
              {items.map((l) => {
                const found = !!discovered[l.id];
                return (
                  <Tap
                    key={l.id}
                    style={[styles.row, !found && styles.rowLocked]}
                    hoverStyle={found ? styles.rowHover : undefined}
                    onPress={found ? () => setOpen(l) : undefined}
                    disabled={!found}
                  >
                    <View style={[styles.rowIcon, !found && styles.rowIconLocked]}>
                      {found ? (
                        <PieceGlyph flat type={l.kind === 'opening' ? 'n' : 'r'} color={iconSide} size={24} />
                      ) : (
                        <Text style={styles.lock}>?</Text>
                      )}
                    </View>
                    <View style={styles.rowText}>
                      <Text style={styles.rowTitle}>{found ? l.name : 'Locked'}</Text>
                      <Text style={styles.rowDesc} numberOfLines={2}>
                        {found ? l.idea : `Hint: it starts 1.${l.moves.slice(0, 2).join(' ')}`}
                      </Text>
                    </View>
                    {found && <Icon name="chevronRight" size={16} />}
                  </Tap>
                );
              })}
              </ResponsiveGrid>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: edge.screen, paddingTop: 8 },
  containerWeb: { maxWidth: 1120 },
  readable: { maxWidth: 760 },
  playButtonWeb: { alignSelf: 'flex-start', paddingHorizontal: 26 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 21, fontWeight: '800' },
  scroll: { gap: 14, paddingBottom: 28 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
  },
  summaryIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.gold(0.14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: { flex: 1, gap: 3 },
  summaryTitle: { color: colors.text, fontWeight: '800', fontSize: 15 },
  summaryDesc: { color: colors.inkText(0.6), fontSize: 12.5, lineHeight: 17 },
  playButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.gold(0.55),
    backgroundColor: colors.gold(0.08),
    borderRadius: 12,
    paddingVertical: 10,
  },
  playButtonHover: { backgroundColor: colors.gold(0.16) },
  playText: { color: colors.text, fontWeight: '800', fontSize: 14 },
  section: { gap: 8, marginTop: 6 },
  sectionTitle: { color: colors.accentText, fontSize: 11, fontWeight: '800', letterSpacing: 1.6, marginBottom: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
  },
  rowHover: { backgroundColor: colors.surfaceAlt, borderColor: colors.gold(0.45) },
  rowLocked: { opacity: 0.5, borderStyle: 'dashed' },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: colors.gold(0.12),
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconLocked: { backgroundColor: colors.ink(0.06) },
  lock: { color: colors.inkText(0.6), fontWeight: '800', fontSize: 18 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  rowDesc: { color: colors.inkText(0.55), fontSize: 12.5, lineHeight: 17 },
}));
