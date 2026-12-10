import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { edge } from '../constants/theme';
import { useLayout } from '../lib/useLayout';
import type { ParsedMove } from '../lib/moves';
import { MoveList } from './MoveList';
import { makeStyles } from '../lib/theme';

type Props = {
  /** Back button / time-control pill / sound toggle row. */
  header: ReactNode;
  opponentBar: ReactNode;
  selfBar: ReactNode;
  renderBoard: (opts: { size: number; wide: boolean }) => ReactNode;
  moves: ParsedMove[];
  activePly?: number | null;
  onSelectPly?: (ply: number) => void;
  /** Extra controls between the board and the actions (e.g. replay step buttons). */
  extra?: ReactNode;
  actions?: ReactNode;
  /** Extra vertical space (px) the phone layout must leave for `extra`, so the board shrinks to fit. */
  reserve?: number;
};

/**
 * One layout for every board screen. Phones (native and narrow web) get the familiar stacked
 * layout: header, move strip, opponent, board, you, actions. On a desktop-width browser the
 * board grows to fit the window and the header, move list and actions move into a side panel.
 */
export function GameFrame({
  header,
  opponentBar,
  selfBar,
  renderBoard,
  moves,
  activePly,
  onSelectPly,
  extra,
  actions,
  reserve = 0,
}: Props) {
  const styles = useStyles();
  const { wide, boardSize, compact, sidePanelWidth } = useLayout(reserve);

  if (wide) {
    return (
      <View style={[styles.wideRoot, compact && styles.wideRootCompact, sidePanelWidth > 340 && styles.wideRootRoomy]}>
        <View style={[styles.wideBoardColumn, { width: boardSize }]}>
          {opponentBar}
          {renderBoard({ size: boardSize, wide: true })}
          {selfBar}
        </View>
        <View style={[styles.sidePanel, { width: sidePanelWidth }]}>
          {header}
          <View style={[styles.panelMoves, extra ? styles.panelMovesShort : null]}>
            <MoveList moves={moves} variant="panel" activePly={activePly} onSelectPly={onSelectPly} />
          </View>
          {extra}
          {actions}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.phoneRoot}>
      {header}
      <MoveList moves={moves} variant="strip" activePly={activePly} onSelectPly={onSelectPly} />
      {opponentBar}
      {renderBoard({ size: boardSize, wide: false })}
      {selfBar}
      {/* Coach card and buttons live in the space under the board. On a short phone screen that space is small, so it
          scrolls instead of pushing Resign / Draw under the phone's navigation bar. */}
      {(extra || actions) && (
        <ScrollView
          style={styles.phoneControls}
          contentContainerStyle={styles.phoneControlsContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
        >
          {extra}
          {actions}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  phoneRoot: { flex: 1, alignItems: 'center', paddingTop: 8, paddingHorizontal: edge.game },
  phoneControls: { width: '100%', flex: 1, minHeight: 0 },
  phoneControlsContent: { alignItems: 'center', paddingBottom: 12 },
  wideRoot: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  wideRootCompact: { paddingVertical: 8 },
  wideRootRoomy: { gap: 40 },
  wideBoardColumn: { alignItems: 'center' },
  sidePanel: {
    alignSelf: 'stretch',
    maxHeight: 820,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  panelMoves: { flex: 1, minHeight: 160 },
  // With docked panels (camera / chat) under it, the move list gives way first on short windows.
  panelMovesShort: { minHeight: 100 },
}));
