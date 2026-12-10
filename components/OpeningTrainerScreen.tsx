import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useBackGuard } from '../lib/backGuard';
import { ENGINE_NAME } from '../lib/brand';
import { useProgress } from '../lib/progress';
import { COURSES, COURSE_BY_ID, type Course } from '../lib/repertoire';
import { Icon } from './Icon';
import { Dots, LearnHeader, ProgressBar, useLearnContainer, useLearnStyles, useLearnWeb } from './LearnKit';
import { PieceGlyph } from './PieceGlyph';
import { ResponsiveGrid } from './ResponsiveGrid';
import { Tap } from './Tap';
import { TrainerSession } from './TrainerSession';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  onBack: () => void;
  onPlayOn: (pgn: string, side: 'w' | 'b') => void;
};

type View_ = { kind: 'list' } | { kind: 'course'; id: string } | { kind: 'session'; id: string; focus: string | null };

/** Learn > Opening trainer: pick an opening, pick a line (or let Zeno surprise you), then play it out. */
export function OpeningTrainerScreen({ onBack, onPlayOn }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const ls = useLearnStyles();
  const container = useLearnContainer();
  const web = useLearnWeb();
  const [view, setView] = useState<View_>({ kind: 'list' });
  const progress = useProgress();

  function back() {
    if (view.kind === 'session') setView({ kind: 'course', id: view.id });
    else if (view.kind === 'course') setView({ kind: 'list' });
    else onBack();
  }
  // Session handles its own back guard; list / course steps back one level.
  useBackGuard(
    view.kind === 'session'
      ? null
      : () => {
          if (view.kind === 'course') {
            setView({ kind: 'list' });
            return true;
          }
          return false;
        }
  );

  if (view.kind === 'session') {
    const course = COURSE_BY_ID[view.id];
    return (
      <TrainerSession
        key={`${view.id}-${view.focus ?? 'any'}`}
        course={course}
        focus={view.focus}
        onExit={back}
        onChooseLine={() => setView({ kind: 'course', id: view.id })}
        onPlayOn={onPlayOn}
      />
    );
  }

  const learnedIn = (c: Course) => c.variations.filter((v) => progress.lines[v.id]).length;

  if (view.kind === 'course') {
    const course = COURSE_BY_ID[view.id];
    const learned = learnedIn(course);
    return (
      <View style={container}>
        <LearnHeader title={course.name} onBack={back} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ls.scroll} showsVerticalScrollIndicator={false}>
          <View style={web.wide ? styles.courseRow : styles.courseStack}>
            <View style={[ls.scroll, web.wide ? styles.courseLeft : undefined, { paddingBottom: 0 }]}>
            <View style={styles.hero}>
              <View style={course.side === 'w' && styles.whiteHeroTile}>
                <PieceGlyph flat type="n" color={course.side} size={34} />
              </View>
              <View style={styles.heroText}>
                <Text style={ls.cardTitle}>{course.tagline}</Text>
                <Text style={ls.muted}>
                  You play {course.side === 'w' ? 'White' : 'Black'} · {learned} of {course.variations.length} lines learned
                </Text>
                <ProgressBar value={learned} total={course.variations.length} />
              </View>
            </View>

            <Text style={ls.body}>{course.idea}</Text>

            <Text style={ls.sectionLabel}>YOUR PLAN</Text>
            {course.plan.map((p) => (
              <View key={p} style={styles.planRow}>
                <Icon name="check" size={14} color={colors.accentText} />
                <Text style={[ls.body, styles.planText]}>{p}</Text>
              </View>
            ))}

            <Tap style={ls.primary} hoverStyle={ls.primaryHover} onPress={() => setView({ kind: 'session', id: course.id, focus: null })}>
              <Icon name="lightning" size={16} color={colors.onAccent} />
              <Text style={ls.primaryText}>Start: {ENGINE_NAME} surprises me</Text>
            </Tap>
            <Text style={ls.muted}>
              {ENGINE_NAME} picks a different reply each time (favouring lines you haven’t learned yet), so every game teaches a new branch.
            </Text>

            </View>
            <View style={[ls.scroll, web.wide ? styles.courseRight : undefined, { paddingBottom: 0 }]}>
            <Text style={ls.sectionLabel}>OR STUDY ONE LINE</Text>
            <ResponsiveGrid minItemWidth={300} maxColumns={2}>
            {course.variations.map((v) => {
              const count = progress.lines[v.id]?.count ?? 0;
              return (
                <Tap key={v.id} style={ls.card} hoverStyle={ls.cardHover} onPress={() => setView({ kind: 'session', id: course.id, focus: v.id })}>
                  <View style={[styles.statusDot, count > 0 && styles.statusDone]}>
                    {count > 0 ? <Icon name="check" size={14} color="#0D0B1A" /> : <Text style={styles.statusNum}>{course.variations.indexOf(v) + 1}</Text>}
                  </View>
                  <View style={ls.cardText}>
                    <View style={styles.titleRow}>
                      <Text style={ls.cardTitle}>{v.name}</Text>
                      {v.trap && (
                        <View style={styles.trap}>
                          <Text style={styles.trapText}>TRAP</Text>
                        </View>
                      )}
                    </View>
                    <Text style={ls.cardDesc}>{v.blurb}</Text>
                  </View>
                  <Icon name="chevronRight" size={16} />
                </Tap>
              );
            })}
            </ResponsiveGrid>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  const total = COURSES.reduce((n, c) => n + c.variations.length, 0);
  const learnedAll = COURSES.reduce((n, c) => n + learnedIn(c), 0);
  return (
    <View style={container}>
      <LearnHeader title="Opening trainer" onBack={back} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ls.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[ls.body, web.readable]}>
          Choose an opening. You play your side, {ENGINE_NAME} plays the other, explaining each move and answering differently every time.
        </Text>
        <ProgressBar value={learnedAll} total={total} />
        <Text style={ls.muted}>
          {learnedAll} of {total} lines learned
        </Text>
        {(['w', 'b'] as const).map((side) => (
          <View key={side} style={styles.group}>
            <Text style={ls.sectionLabel}>{side === 'w' ? 'LEARN AS WHITE' : 'LEARN AS BLACK'}</Text>
            <ResponsiveGrid minItemWidth={320} gap={8}>
            {COURSES.filter((c) => c.side === side).map((c) => (
              <Tap key={c.id} style={ls.card} hoverStyle={ls.cardHover} onPress={() => setView({ kind: 'course', id: c.id })}>
                <View style={[ls.cardIcon, c.side === 'w' && styles.whiteTile]}>
                  <PieceGlyph flat type="n" color={c.side} size={28} />
                </View>
                <View style={ls.cardText}>
                  <View style={styles.titleRow}>
                    <Text style={ls.cardTitle}>{c.name}</Text>
                    <Dots n={c.level} />
                  </View>
                  <Text style={ls.cardDesc}>{c.tagline}</Text>
                  <Text style={ls.muted}>
                    {learnedIn(c)}/{c.variations.length} lines
                  </Text>
                </View>
                <Icon name="chevronRight" size={16} />
              </Tap>
            ))}
            </ResponsiveGrid>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  // A white piece needs a dark tile to stand out on the light theme (nothing changes on the dark theme).
  whiteTile: { backgroundColor: colors.dl(colors.gold(0.14), '#2B2750') },
  whiteHeroTile: { padding: colors.isDark ? 0 : 7, borderRadius: 12, backgroundColor: colors.dl('transparent', '#2B2750') },
  hero: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
  },
  heroText: { flex: 1, gap: 4 },
  group: { gap: 8 },
  courseStack: { gap: 12 },
  courseRow: { flexDirection: 'row', gap: 28, alignItems: 'flex-start' },
  courseLeft: { width: 400, flexShrink: 0 },
  courseRight: { flex: 1, minWidth: 0 },
  planRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  planText: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  trap: { backgroundColor: 'rgba(220, 38, 38, 0.2)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  trapText: { color: colors.dl('#FCA5A5', '#B91C1C'), fontSize: 9.5, fontWeight: '800', letterSpacing: 1 },
  statusDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center' },
  statusDone: { backgroundColor: '#2F9E44' },
  statusNum: { color: colors.inkText(0.7), fontWeight: '800', fontSize: 12 },
}));
