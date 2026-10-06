import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { Icon } from './Icon';

type ConfirmDialogProps = {
  visible: boolean;
  icon: 'flag' | 'handshake';
  iconColor: string;
  title: string;
  message: string;
  cancelLabel: string;
  confirmLabel: string;
  confirmColor: string;
  confirmTextColor: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({
  visible,
  icon,
  iconColor,
  title,
  message,
  cancelLabel,
  confirmLabel,
  confirmColor,
  confirmTextColor,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Icon name={icon} color={iconColor} size={40} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.row}>
            <Pressable style={styles.outlineButton} onPress={onCancel} hitSlop={6}>
              <Text style={styles.outlineButtonText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              style={[styles.solidButton, { backgroundColor: confirmColor }]}
              onPress={onConfirm}
              hitSlop={6}
            >
              <Text style={[styles.solidButtonText, { color: confirmTextColor }]}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export type ResultOutcome = 'won' | 'lost' | 'draw';

type ResultProps = {
  outcome: ResultOutcome;
  reason: string;
  duration: string;
  moves: number;
  onRematch: () => void;
  onExit: () => void;
  rematchLabel?: string;
  /** Optional: open the finished game's move-by-move replay. */
  onReview?: () => void;
};

const RESULT_COPY: Record<ResultOutcome, { icon: 'handshake' | 'flag' | 'crown'; color: string; title: string }> = {
  won: { icon: 'crown', color: boardTheme.selected, title: 'Victory' },
  lost: { icon: 'flag', color: boardTheme.check, title: 'Defeat' },
  draw: { icon: 'handshake', color: boardTheme.selected, title: 'Draw' },
};

export function GameResultScreen({
  outcome,
  reason,
  duration,
  moves,
  onRematch,
  onExit,
  rematchLabel = 'Rematch',
  onReview,
}: ResultProps) {
  const copy = RESULT_COPY[outcome];
  return (
    <View style={styles.resultWrap}>
      <View style={styles.card}>
        <Icon name={copy.icon} color={copy.color} size={52} />
        <Text style={[styles.resultTitle, { color: copy.color }]}>{copy.title}</Text>
        <Text style={styles.message}>{reason}</Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Icon name="clock" color={boardTheme.selected} size={18} />
            <Text style={styles.statLabel}>Duration</Text>
            <Text style={styles.statValue}>{duration}</Text>
          </View>
          <View style={styles.statBox}>
            <Icon name="crown" color={boardTheme.selected} size={18} />
            <Text style={styles.statLabel}>Moves</Text>
            <Text style={styles.statValue}>{moves}</Text>
          </View>
        </View>

        <Pressable style={styles.rematchButton} onPress={onRematch} hitSlop={6}>
          <Text style={styles.rematchButtonText}>{rematchLabel}</Text>
        </Pressable>
        {onReview && (
          <Pressable style={styles.exitButton} onPress={onReview} hitSlop={6}>
            <Icon name="history" color={boardTheme.light} size={16} />
            <Text style={styles.outlineButtonText}>Review moves</Text>
          </Pressable>
        )}
        <Pressable style={styles.exitButton} onPress={onExit} hitSlop={6}>
          <Icon name="close" color={boardTheme.light} size={16} />
          <Text style={styles.outlineButtonText}>Exit to Home</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 8, 24, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  resultWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    width: '100%',
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: boardTheme.surface,
    borderRadius: 20,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
  },
  title: { color: boardTheme.light, fontSize: 19, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  resultTitle: { fontSize: 28, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  message: { color: boardTheme.light, opacity: 0.6, fontSize: 14, marginTop: 6, textAlign: 'center' },
  row: { flexDirection: 'row', width: '100%', gap: 12, marginTop: 22 },
  outlineButton: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: 'rgba(240, 234, 214, 0.3)',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  outlineButtonText: { color: boardTheme.light, fontWeight: '700', fontSize: 15 },
  solidButton: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  solidButtonText: { fontWeight: '800', fontSize: 15 },
  statsRow: { flexDirection: 'row', width: '100%', gap: 12, marginTop: 24, marginBottom: 24 },
  statBox: {
    flex: 1,
    backgroundColor: boardTheme.background,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 4,
  },
  statLabel: { color: boardTheme.light, opacity: 0.55, fontSize: 12, marginTop: 2 },
  statValue: { color: boardTheme.light, fontWeight: '800', fontSize: 18 },
  rematchButton: {
    width: '100%',
    backgroundColor: boardTheme.selected,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  rematchButtonText: { color: boardTheme.dark, fontWeight: '800', fontSize: 16 },
  exitButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(240, 234, 214, 0.3)',
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 12,
  },
});
