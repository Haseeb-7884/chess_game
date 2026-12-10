import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ENGINE_NAME } from '../lib/brand';
import { OPENING_COUNT } from '../lib/openings';
import { useDiscoveries } from '../lib/discoveries';
import { useProgress } from '../lib/progress';
import { VARIATION_COUNT } from '../lib/repertoire';
import { PUZZLE_LIST } from '../lib/puzzles';
import { Icon } from './Icon';
import { LearnHeader, ProgressBar, useLearnContainer, useLearnStyles, useLearnWeb } from './LearnKit';
import { ResponsiveGrid } from './ResponsiveGrid';
import { Tap } from './Tap';
import { ZenoAvatar } from './ZenoAvatar';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  onBack?: () => void;
  onOpenTrainer: () => void;
  onOpenPuzzles: () => void;
  onOpenLibrary: () => void;
  onPlayZeno: () => void;
};

/** The Learn tab: where Zeno teaches. Pick openings, puzzles, or the library of what you have met. */
export function LearnHubScreen({ onBack, onOpenTrainer, onOpenPuzzles, onOpenLibrary, onPlayZeno }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const ls = useLearnStyles();
  const container = useLearnContainer();
  const web = useLearnWeb();
  const progress = useProgress();
  const { unlockedCount } = useDiscoveries();
  const linesDone = Object.keys(progress.lines).length;
  const solved = Object.values(progress.puzzles).filter((p) => p.solved).length;

  return (
    <View style={container}>
      <LearnHeader title="Learn chess" onBack={onBack} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ls.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.intro, web.readable]}>
          <ZenoAvatar size={44} />
          <View style={styles.introText}>
            <Text style={styles.introTitle}>Hi, I’m {ENGINE_NAME}</Text>
            <Text style={ls.muted}>
              I’m your coach. I won’t just beat you: I’ll show you the ideas behind every move. Pick something to learn.
            </Text>
          </View>
        </View>

        <ResponsiveGrid minItemWidth={320}>
        <Tap style={ls.card} hoverStyle={ls.cardHover} onPress={onOpenTrainer}>
          <View style={ls.cardIcon}>
            <Icon name="book" color={colors.accentText} size={24} />
          </View>
          <View style={ls.cardText}>
            <Text style={ls.cardTitle}>Opening trainer</Text>
            <Text style={ls.cardDesc}>
              How to play the Queen’s Gambit, London System, Sicilian and more. {ENGINE_NAME} replies in a different way each time so you see every variation.
            </Text>
            <ProgressBar value={linesDone} total={VARIATION_COUNT} />
            <Text style={ls.muted}>
              {linesDone} of {VARIATION_COUNT} lines learned
            </Text>
          </View>
          <Icon name="chevronRight" size={18} />
        </Tap>

        <Tap style={ls.card} hoverStyle={ls.cardHover} onPress={onOpenPuzzles}>
          <View style={ls.cardIcon}>
            <Icon name="puzzle" color={colors.accentText} size={24} />
          </View>
          <View style={ls.cardText}>
            <Text style={ls.cardTitle}>Puzzles</Text>
            <Text style={ls.cardDesc}>
              Checkmates in 1, 2 and 3, tactics, stalemate tricks and endgames. Every puzzle explains why the answer works.
            </Text>
            <ProgressBar value={solved} total={Math.max(1, PUZZLE_LIST.length)} color={colors.dl('#2F9E44', '#15803D')} />
            <Text style={ls.muted}>
              {solved} of {PUZZLE_LIST.length} solved
            </Text>
          </View>
          <Icon name="chevronRight" size={18} />
        </Tap>

        <Tap style={ls.card} hoverStyle={ls.cardHover} onPress={onOpenLibrary}>
          <View style={ls.cardIcon}>
            <Icon name="board" color={colors.accentText} size={24} />
          </View>
          <View style={ls.cardText}>
            <Text style={ls.cardTitle}>Opening library</Text>
            <Text style={ls.cardDesc}>
              Every opening and formation you meet while playing {ENGINE_NAME} is saved here. {unlockedCount} of {OPENING_COUNT} found.
            </Text>
          </View>
          <Icon name="chevronRight" size={18} />
        </Tap>
        </ResponsiveGrid>

        <Tap style={[ls.secondary, web.button]} hoverStyle={ls.secondaryHover} onPress={onPlayZeno} hitSlop={{ top: 4, bottom: 4 }}>
          <Icon name="lightning" size={16} color={colors.accentText} />
          <Text style={ls.secondaryText}>Play a game with {ENGINE_NAME}</Text>
        </Tap>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  intro: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    backgroundColor: colors.gold(0.08),
    borderWidth: 1,
    borderColor: colors.gold(0.3),
    borderRadius: 16,
    padding: 14,
  },
  introText: { flex: 1, gap: 3 },
  introTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
}));
