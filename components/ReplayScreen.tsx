import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import type { ReplayTarget } from '../lib/history';
import { START_FEN, buildExportPgn, parseMoves, resultToken } from '../lib/moves';
import { ChessBoard } from './ChessBoard';
import { GameFrame } from './GameFrame';
import { HighlightShareButton } from './highlights/HighlightShare';
import { Icon } from './Icon';
import { PlayerBar } from './PlayerBar';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  target: ReplayTarget;
  onBack: () => void;
};

/** Step through a finished game move by move (online or vs computer). */
export function ReplayScreen({ target, onBack }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const moves = useMemo(() => parseMoves(target.pgn), [target.pgn]);
  const [ply, setPly] = useState(moves.length);
  const [shared, setShared] = useState<string | null>(null);

  const total = moves.length;
  const go = useCallback((next: number) => setPly(Math.max(0, Math.min(total, next))), [total]);

  // Arrow keys / Home / End on the web.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1));
      else if (e.key === 'ArrowRight') setPly((p) => Math.min(total, p + 1));
      else if (e.key === 'Home') setPly(0);
      else if (e.key === 'End') setPly(total);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  const fen = ply === 0 ? START_FEN : moves[ply - 1].fen;
  const current = ply > 0 ? moves[ply - 1] : null;
  const highlight = current ? { from: current.from, to: current.to } : null;

  const topColor = target.myColor === 'w' ? 'b' : 'w';
  const bar = (color: 'w' | 'b', self: boolean) => (
    <PlayerBar
      name={color === 'w' ? target.whiteName : target.blackName}
      rating={color === 'w' ? target.whiteRating : target.blackRating}
      subtitle={color === 'w' ? 'White' : 'Black'}
      self={self}
    />
  );

  async function handleShare() {
    const text = buildExportPgn(target.pgn, {
      white: target.whiteName,
      black: target.blackName,
      result: resultToken(target.result),
    });
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setShared('PGN copied to clipboard');
      } else {
        await Share.share({ message: text });
      }
    } catch {
      setShared('Could not share this game');
    }
    setTimeout(() => setShared(null), 2500);
  }

  const header = (
    <View style={styles.topRow}>
      <Tap onPress={onBack} hitSlop={12} style={styles.iconButton} accessibilityLabel="Back">
        <Icon name="chevronLeft" size={18} />
      </Tap>
      <View style={styles.pill}>
        <Text style={styles.pillText} numberOfLines={1}>
          {target.summary}
        </Text>
      </View>
      <Tap onPress={handleShare} hitSlop={12} style={styles.iconButton} accessibilityLabel="Share this game">
        <Icon name="share" size={16} />
      </Tap>
    </View>
  );

  const extra = (
    <View style={styles.controls}>
      <StepButton label="«" onPress={() => go(0)} disabled={ply === 0} />
      <StepButton label="‹" onPress={() => go(ply - 1)} disabled={ply === 0} />
      <Text style={styles.counter}>
        {ply} / {total}
      </Text>
      <StepButton label="›" onPress={() => go(ply + 1)} disabled={ply === total} />
      <StepButton label="»" onPress={() => go(total)} disabled={ply === total} />
    </View>
  );

  const actions = (
    <View style={styles.actionRow}>
      <View style={styles.buttonsRow}>
        <Tap style={styles.shareButton} onPress={handleShare}>
          <Icon name="share" size={16} color={colors.onAccent} />
          <Text style={styles.shareText}>{Platform.OS === 'web' ? 'Copy PGN' : 'Share PGN'}</Text>
        </Tap>
        <HighlightShareButton target={target} initialPly={ply} variant="solid" />
      </View>
      {shared && <Text style={styles.sharedNote}>{shared}</Text>}
    </View>
  );

  return (
    <View style={styles.container}>
      <GameFrame
        header={header}
        opponentBar={bar(topColor, false)}
        selfBar={bar(target.myColor, true)}
        moves={moves}
        activePly={ply}
        onSelectPly={go}
        extra={extra}
        actions={actions}
        renderBoard={({ size, wide }) => (
          <ChessBoard
            size={size}
            showStatus={false}
            fen={fen}
            orientation={target.myColor}
            interactive={false}
            highlightMove={highlight}
            showCoordinates={wide || size >= 300}
          />
        )}
      />
    </View>
  );
}

function StepButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  const styles = useStyles();
  return (
    <Tap onPress={onPress} disabled={disabled} style={[styles.step, disabled && styles.stepDisabled]} hitSlop={6}>
      <Text style={styles.stepText}>{label}</Text>
    </Tap>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 8,
    gap: 10,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexShrink: 1,
    backgroundColor: colors.ink(0.08),
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  pillText: { color: colors.inkText(0.85), fontSize: 13, fontWeight: '700' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 10,
  },
  step: {
    width: 52,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.ink(0.1),
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: { opacity: 0.3 },
  stepText: { color: colors.text, fontSize: 24, fontWeight: '700', marginTop: -2 },
  counter: { color: colors.inkText(0.7), fontSize: 13, fontWeight: '700', minWidth: 52, textAlign: 'center' },
  actionRow: { alignItems: 'center', gap: 6, marginTop: 10, paddingBottom: 8, width: '100%' },
  buttonsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  shareText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
  sharedNote: { color: colors.inkText(0.6), fontSize: 12 },
}));
