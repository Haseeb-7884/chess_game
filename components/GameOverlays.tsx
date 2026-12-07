import { Modal, StyleSheet, Text, View } from 'react-native';
import type { Palette } from '../constants/theme';
import type { ReplayTarget } from '../lib/history';
import { HighlightShareButton } from './highlights/HighlightShare';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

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
  const styles = useStyles();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Icon name={icon} color={iconColor} size={40} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.row}>
            <Tap style={styles.outlineButton} onPress={onCancel} hitSlop={6}>
              <Text style={styles.outlineButtonText}>{cancelLabel}</Text>
            </Tap>
            <Tap
              style={[styles.solidButton, { backgroundColor: confirmColor }]}
              onPress={onConfirm}
              hitSlop={6}
            >
              <Text style={[styles.solidButtonText, { color: confirmTextColor }]}>{confirmLabel}</Text>
            </Tap>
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
  /** Optional: the finished game, so the player can share a highlight card (checkmate, big capture, ...). */
  highlight?: ReplayTarget | null;
};

function resultCopy(colors: Palette, outcome: ResultOutcome): { icon: 'handshake' | 'flag' | 'crown'; color: string; title: string } {
  switch (outcome) {
    case 'won':
      return { icon: 'crown', color: colors.accentText, title: 'Victory' };
    case 'lost':
      return { icon: 'flag', color: colors.dangerText, title: 'Defeat' };
    default:
      return { icon: 'handshake', color: colors.accentText, title: 'Draw' };
  }
}

export function GameResultScreen({
  outcome,
  reason,
  duration,
  moves,
  onRematch,
  onExit,
  rematchLabel = 'Rematch',
  onReview,
  highlight,
}: ResultProps) {
  const colors = useTheme();
  const styles = useStyles();
  const copy = resultCopy(colors, outcome);
  return (
    <View style={styles.resultWrap}>
      <View style={styles.card}>
        <Icon name={copy.icon} color={copy.color} size={52} />
        <Text style={[styles.resultTitle, { color: copy.color }]}>{copy.title}</Text>
        <Text style={styles.message}>{reason}</Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Icon name="clock" color={colors.accentText} size={18} />
            <Text style={styles.statLabel}>Duration</Text>
            <Text style={styles.statValue}>{duration}</Text>
          </View>
          <View style={styles.statBox}>
            <Icon name="crown" color={colors.accentText} size={18} />
            <Text style={styles.statLabel}>Moves</Text>
            <Text style={styles.statValue}>{moves}</Text>
          </View>
        </View>

        <Tap style={styles.rematchButton} onPress={onRematch} hitSlop={6}>
          <Text style={styles.rematchButtonText}>{rematchLabel}</Text>
        </Tap>
        {onReview && (
          <Tap style={styles.exitButton} onPress={onReview} hitSlop={6}>
            <Icon name="history" color={colors.text} size={16} />
            <Text style={styles.outlineButtonText}>Review moves</Text>
          </Tap>
        )}
        {highlight && <HighlightShareButton target={highlight} />}
        <Tap style={styles.exitButton} onPress={onExit} hitSlop={6}>
          <Icon name="close" color={colors.text} size={16} />
          <Text style={styles.outlineButtonText}>Exit to Home</Text>
        </Tap>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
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
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { color: colors.text, fontSize: 19, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  resultTitle: { fontSize: 28, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  message: { color: colors.inkText(0.6), fontSize: 14, marginTop: 6, textAlign: 'center' },
  row: { flexDirection: 'row', width: '100%', gap: 12, marginTop: 22 },
  outlineButton: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.ink(0.3),
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  outlineButtonText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  solidButton: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  solidButtonText: { fontWeight: '800', fontSize: 15 },
  statsRow: { flexDirection: 'row', width: '100%', gap: 12, marginTop: 24, marginBottom: 24 },
  statBox: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 4,
  },
  statLabel: { color: colors.inkText(0.55), fontSize: 12, marginTop: 2 },
  statValue: { color: colors.text, fontWeight: '800', fontSize: 18 },
  rematchButton: {
    width: '100%',
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  rematchButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 16 },
  exitButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.ink(0.3),
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 12,
  },
}));
