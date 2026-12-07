import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { toPairs, type ParsedMove } from '../lib/moves';
import { makeStyles } from '../lib/theme';

type Props = {
  moves: ParsedMove[];
  /** 'strip' = one scrolling line (phones), 'panel' = numbered rows (desktop side panel). */
  variant: 'strip' | 'panel';
  /** 1-based ply currently shown (replay). Omit to follow the live game. */
  activePly?: number | null;
  onSelectPly?: (ply: number) => void;
};

export function MoveList({ moves, variant, activePly, onSelectPly }: Props) {
  const styles = useStyles();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const live = activePly === undefined || activePly === null;
  const shownPly = live ? moves.length : activePly;

  useEffect(() => {
    if (!live) return;
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(timer);
  }, [moves.length, live]);

  const pairs = toPairs(moves);

  if (variant === 'strip') {
    return (
      <View style={styles.stripWrap}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stripContent}
        >
          {moves.length === 0 ? (
            <Text style={styles.placeholder}>Moves will appear here</Text>
          ) : (
            pairs.map((pair) => (
              <View key={pair.number} style={styles.stripPair}>
                <Text style={styles.number}>{pair.number}.</Text>
                {pair.white && (
                  <Cell move={pair.white} ply={pair.whitePly} shownPly={shownPly} onSelectPly={onSelectPly} />
                )}
                {pair.black && (
                  <Cell move={pair.black} ply={pair.blackPly} shownPly={shownPly} onSelectPly={onSelectPly} />
                )}
              </View>
            ))
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" ref={scrollRef} style={styles.panel} contentContainerStyle={styles.panelContent}>
      {moves.length === 0 ? (
        <Text style={styles.placeholder}>No moves yet — White to play.</Text>
      ) : (
        pairs.map((pair) => (
          <View key={pair.number} style={styles.panelRow}>
            <Text style={[styles.number, styles.panelNumber]}>{pair.number}.</Text>
            <View style={styles.panelCell}>
              {pair.white && (
                <Cell move={pair.white} ply={pair.whitePly} shownPly={shownPly} onSelectPly={onSelectPly} wide />
              )}
            </View>
            <View style={styles.panelCell}>
              {pair.black && (
                <Cell move={pair.black} ply={pair.blackPly} shownPly={shownPly} onSelectPly={onSelectPly} wide />
              )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function Cell({
  move,
  ply,
  shownPly,
  onSelectPly,
  wide,
}: {
  move: ParsedMove;
  ply: number;
  shownPly: number;
  onSelectPly?: (ply: number) => void;
  wide?: boolean;
}) {
  const styles = useStyles();
  const active = ply === shownPly;
  return (
    <Pressable
      disabled={!onSelectPly}
      onPress={() => onSelectPly?.(ply)}
      style={[styles.cell, wide && styles.cellWide, active && styles.cellActive]}
    >
      <Text style={[styles.san, active && styles.sanActive]}>{move.san}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  stripWrap: { width: '100%', height: 30, justifyContent: 'center', marginBottom: 4 },
  stripContent: { alignItems: 'center', gap: 10, paddingHorizontal: 2 },
  stripPair: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  number: { color: colors.inkText(0.4), fontSize: 12, fontWeight: '600' },
  placeholder: { color: colors.inkText(0.4), fontSize: 12 },
  cell: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  cellWide: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, alignSelf: 'stretch' },
  cellActive: { backgroundColor: colors.accent },
  san: { color: colors.text, fontSize: 13, fontWeight: '700' },
  sanActive: { color: colors.onAccent },
  panel: { flex: 1, minHeight: 120 },
  panelContent: { paddingVertical: 4 },
  panelRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 1 },
  panelNumber: { width: 34, textAlign: 'right', paddingRight: 8 },
  panelCell: { flex: 1 },
}));
