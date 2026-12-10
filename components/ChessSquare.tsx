import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Color, PieceSymbol, Square } from 'chess.js';
import { boardTheme } from '../constants/theme';
import { PieceGlyph } from './PieceGlyph';

type Props = {
  square: Square;
  size: number;
  /** The piece standing here (primitives, so a square is only redrawn when its own piece changes). */
  pieceType?: PieceSymbol;
  pieceColor?: Color;
  isDark: boolean;
  lightColor?: string;
  darkColor?: string;
  isSelected: boolean;
  isLastMove: boolean;
  isHint?: boolean;
  isCheck: boolean;
  isLegalTarget: boolean;
  isDragging: boolean;
  fileLabel?: string;
  rankLabel?: string;
};

// Drawing only. Taps and drags are handled by ONE gesture detector around the whole board (components/ChessBoard.tsx),
// which works out the square from the touch position. (Before, each of the 64 squares had its own detector and three
// gesture objects, rebuilt on every render - slow to appear and slow to react on a phone.)
function ChessSquareView({
  square,
  size,
  pieceType,
  pieceColor,
  isDark,
  lightColor = boardTheme.light,
  darkColor = boardTheme.dark,
  isSelected,
  isLastMove,
  isHint = false,
  isCheck,
  isLegalTarget,
  isDragging,
  fileLabel,
  rankLabel,
}: Props) {
  const backgroundColor = isDark ? darkColor : lightColor;
  const labelColor = isDark ? lightColor : darkColor;
  const labelSize = Math.max(8, Math.round(size * 0.2));

  return (
    <View style={[styles.square, { width: size, height: size, backgroundColor }]}>
      {isLastMove && <View style={styles.lastMoveOverlay} pointerEvents="none" />}
      {isHint && <View style={styles.hintOverlay} pointerEvents="none" />}
      {isSelected && <View style={styles.selectedOverlay} pointerEvents="none" />}
      {isCheck && <View style={styles.checkOverlay} pointerEvents="none" />}

      {rankLabel && (
        <Text style={[styles.rankLabel, { color: labelColor, fontSize: labelSize }]} pointerEvents="none">
          {rankLabel}
        </Text>
      )}
      {fileLabel && (
        <Text style={[styles.fileLabel, { color: labelColor, fontSize: labelSize }]} pointerEvents="none">
          {fileLabel}
        </Text>
      )}

      {pieceType && pieceColor && !isDragging && <PieceGlyph type={pieceType} color={pieceColor} size={size} />}

      {isLegalTarget && !pieceType && (
        <View
          style={[
            styles.legalDot,
            { width: size * 0.28, height: size * 0.28, borderRadius: size * 0.28 },
          ]}
          pointerEvents="none"
        />
      )}
      {isLegalTarget && !!pieceType && (
        <View style={[styles.legalCaptureRing, { borderRadius: size }]} pointerEvents="none" />
      )}
    </View>
  );
}

/**
 * Memoised: with stable handlers from the board, a square is redrawn only when something about THIS square changed.
 * (Before, all 64 squares and 32 piece drawings were rebuilt on every clock tick and every touch.)
 */
export const ChessSquare = memo(ChessSquareView);

const styles = StyleSheet.create({
  square: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedOverlay: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backgroundColor: boardTheme.selected,
    opacity: 0.55,
  },
  hintOverlay: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backgroundColor: '#2F9E44',
    opacity: 0.6,
  },
  lastMoveOverlay: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backgroundColor: boardTheme.selected,
    opacity: 0.3,
  },
  checkOverlay: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backgroundColor: boardTheme.check,
    opacity: 0.45,
  },
  rankLabel: { position: 'absolute', top: 1, left: 3, fontWeight: '700', opacity: 0.7 },
  fileLabel: { position: 'absolute', bottom: 0, right: 3, fontWeight: '700', opacity: 0.7 },
  legalDot: {
    position: 'absolute',
    backgroundColor: boardTheme.legalMoveDot,
  },
  legalCaptureRing: {
    position: 'absolute',
    width: '92%',
    height: '92%',
    borderWidth: 3,
    borderColor: boardTheme.legalCaptureRing,
  },
});
