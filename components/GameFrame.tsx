import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { SIDE_PANEL_WIDTH, useLayout } from '../lib/useLayout';
import type { ParsedMove } from '../lib/moves';
import { MoveList } from './MoveList';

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
}: Props) {
  const { wide, boardSize } = useLayout();

  if (wide) {
    return (
      <View style={styles.wideRoot}>
        <View style={[styles.wideBoardColumn, { width: boardSize }]}>
          {opponentBar}
          {renderBoard({ size: boardSize, wide: true })}
          {selfBar}
        </View>
        <View style={[styles.sidePanel, { width: SIDE_PANEL_WIDTH }]}>
          {header}
          <View style={styles.panelMoves}>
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
      {extra}
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  phoneRoot: { flex: 1, alignItems: 'center', paddingTop: 8, paddingHorizontal: 16 },
  wideRoot: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  wideBoardColumn: { alignItems: 'center' },
  sidePanel: {
    alignSelf: 'stretch',
    maxHeight: 820,
    backgroundColor: boardTheme.surface,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  panelMoves: { flex: 1, minHeight: 160 },
});
