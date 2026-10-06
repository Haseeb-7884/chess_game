import { Animated, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import type { Color, PieceSymbol, Square } from 'chess.js';
import { boardTheme } from '../constants/theme';
import { PieceGlyph } from './PieceGlyph';

type SquarePiece = { type: PieceSymbol; color: Color } | null;

type Props = {
  square: Square;
  size: number;
  piece: SquarePiece;
  isDark: boolean;
  lightColor?: string;
  darkColor?: string;
  isSelected: boolean;
  isLastMove: boolean;
  isCheck: boolean;
  isLegalTarget: boolean;
  isDragging: boolean;
  draggable: boolean;
  interactive: boolean;
  fileLabel?: string;
  rankLabel?: string;
  pan: Animated.ValueXY;
  onPress: (square: Square) => void;
  onDragStart: (square: Square) => void;
  onDragRelease: (square: Square, translationX: number, translationY: number) => void;
};

// Uses ONLY the gesture-handler responder system for both tap and drag
// (via the Gesture API + GestureDetector), instead of mixing a core RN
// Pressable with a PanGestureHandler. Mixing the two touch systems is
// what produced the "Cannot record touch end without a touch start"
// warning; a single GestureDetector per square removes that conflict.
export function ChessSquare({
  square,
  size,
  piece,
  isDark,
  lightColor = boardTheme.light,
  darkColor = boardTheme.dark,
  isSelected,
  isLastMove,
  isCheck,
  isLegalTarget,
  isDragging,
  draggable,
  interactive,
  fileLabel,
  rankLabel,
  pan,
  onPress,
  onDragStart,
  onDragRelease,
}: Props) {
  const backgroundColor = isDark ? darkColor : lightColor;
  const labelColor = isDark ? lightColor : darkColor;
  const labelSize = Math.max(8, Math.round(size * 0.2));

  const tapGesture = Gesture.Tap().onEnd((_event, success) => {
    if (success) onPress(square);
  });

  const panGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .activeOffsetY([-10, 10])
    .onStart(() => {
      pan.setValue({ x: 0, y: 0 });
      onDragStart(square);
    })
    .onUpdate((event) => {
      pan.setValue({ x: event.translationX, y: event.translationY });
    })
    .onEnd((event) => {
      onDragRelease(square, event.translationX, event.translationY);
    });

  const gesture = !interactive ? Gesture.Manual() : draggable ? Gesture.Race(panGesture, tapGesture) : tapGesture;

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.square, { width: size, height: size, backgroundColor }]}>
        {isLastMove && <View style={styles.lastMoveOverlay} pointerEvents="none" />}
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

        {piece && !isDragging && <PieceGlyph type={piece.type} color={piece.color} size={size} />}

        {isLegalTarget && !piece && (
          <View
            style={[
              styles.legalDot,
              { width: size * 0.28, height: size * 0.28, borderRadius: size * 0.28 },
            ]}
            pointerEvents="none"
          />
        )}
        {isLegalTarget && !!piece && (
          <View style={[styles.legalCaptureRing, { borderRadius: size }]} pointerEvents="none" />
        )}
      </View>
    </GestureDetector>
  );
}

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
