import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useBackGuard } from '../lib/backGuard';
import { useProgress } from '../lib/progress';
import { PACKS, PUZZLE_LIST, THEMES, puzzlesIn, type Pack } from '../lib/puzzles';
import { Icon } from './Icon';
import { Dots, LearnHeader, ProgressBar, useLearnContainer, useLearnStyles, useLearnWeb } from './LearnKit';
import { PuzzlePlayer } from './PuzzlePlayer';
import { ResponsiveGrid } from './ResponsiveGrid';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

type Props = { onBack: () => void };
type V = { kind: 'hub' } | { kind: 'pack'; id: Pack['id'] } | { kind: 'play'; id: Pack['id']; index: number };

/** Learn > Puzzles: packs of puzzles by theme, with progress saved on the device. */
export function PuzzleScreen({ onBack }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const ls = useLearnStyles();
  const container = useLearnContainer();
  const web = useLearnWeb();
  const [view, setView] = useState<V>({ kind: 'hub' });
  const progress = useProgress();

  function back() {
    if (view.kind === 'play') setView({ kind: 'pack', id: view.id });
    else if (view.kind === 'pack') setView({ kind: 'hub' });
    else onBack();
  }
  useBackGuard(
    view.kind === 'hub' || view.kind === 'play'
      ? null
      : () => {
          setView({ kind: 'hub' });
          return true;
        }
  );

  const solvedIn = (id: Pack['id']) => puzzlesIn(id).filter((p) => progress.puzzles[p.id]?.solved).length;

  if (view.kind === 'play') {
    const list = puzzlesIn(view.id);
    const puzzle = list[view.index];
    if (!puzzle) {
      setTimeout(() => setView({ kind: 'pack', id: view.id }), 0);
      return null;
    }
    const next = view.index + 1 < list.length ? () => setView({ kind: 'play', id: view.id, index: view.index + 1 }) : null;
    return <PuzzlePlayer key={puzzle.id} puzzle={puzzle} index={view.index} total={list.length} onExit={back} onNext={next} />;
  }

  if (view.kind === 'pack') {
    const pack = PACKS.find((p) => p.id === view.id)!;
    const list = puzzlesIn(view.id);
    return (
      <View style={container}>
        <LearnHeader title={pack.name} onBack={back} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ls.scroll} showsVerticalScrollIndicator={false}>
          <Text style={[ls.body, web.readable]}>{pack.blurb}</Text>
          <ProgressBar value={solvedIn(view.id)} total={list.length} color={colors.dl('#2F9E44', '#15803D')} />
          <Text style={ls.muted}>
            {solvedIn(view.id)} of {list.length} solved
          </Text>
          <ResponsiveGrid minItemWidth={300}>
          {list.map((p, i) => {
            const rec = progress.puzzles[p.id];
            return (
              <Tap key={p.id} style={ls.card} hoverStyle={ls.cardHover} onPress={() => setView({ kind: 'play', id: view.id, index: i })}>
                <View style={[styles.num, rec?.solved && styles.numDone]}>
                  {rec?.solved ? <Icon name="check" size={14} color="#0D0B1A" /> : <Text style={styles.numText}>{i + 1}</Text>}
                </View>
                <View style={ls.cardText}>
                  <Text style={ls.cardTitle}>{p.title}</Text>
                  <Text style={ls.cardDesc}>{p.prompt}</Text>
                </View>
                <Dots n={p.diff} />
              </Tap>
            );
          })}
          </ResponsiveGrid>
        </ScrollView>
      </View>
    );
  }

  const solvedAll = Object.values(progress.puzzles).filter((p) => p.solved).length;
  // Continue where you left off: the first unsolved puzzle of the first unfinished pack.
  const nextPack = PACKS.find((p) => solvedIn(p.id) < puzzlesIn(p.id).length && puzzlesIn(p.id).length > 0);
  const nextIndex = nextPack ? puzzlesIn(nextPack.id).findIndex((p) => !progress.puzzles[p.id]?.solved) : 0;
  return (
    <View style={container}>
      <LearnHeader title="Puzzles" onBack={back} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ls.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[ls.body, web.readable]}>
          Every puzzle is checked by Zeno. Any move that really works is accepted, and each solution comes with the idea behind it.
        </Text>
        <ProgressBar value={solvedAll} total={Math.max(1, PUZZLE_LIST.length)} color={colors.dl('#2F9E44', '#15803D')} />
        <Text style={ls.muted}>
          {solvedAll} of {PUZZLE_LIST.length} solved
        </Text>
        {nextPack && (
          <Tap style={[ls.primary, web.button]} hoverStyle={ls.primaryHover} onPress={() => setView({ kind: 'play', id: nextPack.id, index: Math.max(0, nextIndex) })}>
            <Icon name="play" size={16} color={colors.onAccent} />
            <Text style={ls.primaryText}>{solvedAll > 0 ? 'Continue' : 'Start'}: {nextPack.name}</Text>
          </Tap>
        )}
        <Text style={ls.sectionLabel}>PACKS</Text>
        <ResponsiveGrid minItemWidth={320}>
        {PACKS.filter((p) => puzzlesIn(p.id).length > 0).map((pack) => (
          <Tap key={pack.id} style={ls.card} hoverStyle={ls.cardHover} onPress={() => setView({ kind: 'pack', id: pack.id })}>
            <View style={ls.cardIcon}>
              <Icon name={pack.icon === 'flag' ? 'flag' : pack.icon === 'crown' ? 'crown' : pack.icon} color={colors.accentText} size={22} />
            </View>
            <View style={ls.cardText}>
              <Text style={ls.cardTitle}>{pack.name}</Text>
              <Text style={ls.cardDesc}>{pack.blurb}</Text>
              <ProgressBar value={solvedIn(pack.id)} total={puzzlesIn(pack.id).length} color={colors.dl('#2F9E44', '#15803D')} />
              <Text style={ls.muted}>
                {solvedIn(pack.id)}/{puzzlesIn(pack.id).length} solved
              </Text>
            </View>
            <Icon name="chevronRight" size={16} />
          </Tap>
        ))}
        </ResponsiveGrid>
        <Text style={ls.sectionLabel}>WHAT YOU WILL MEET</Text>
        <Text style={ls.muted}>
          {['back-rank', 'smothered', 'fork', 'pin', 'skewer', 'discovered', 'stalemate-save', 'stalemate-avoid']
            .map((k) => THEMES[k]?.name)
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  num: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center' },
  numDone: { backgroundColor: '#2F9E44' },
  numText: { color: colors.inkText(0.7), fontWeight: '800', fontSize: 12 },
}));
