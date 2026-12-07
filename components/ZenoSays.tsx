import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ZenoAvatar } from './ZenoAvatar';
import { makeStyles } from '../lib/theme';

/** A speech card: Zeno's face and whatever Zeno wants to say (text, chips, buttons). */
export function ZenoSays({ children, tone = 'plain', minHeight }: { children: ReactNode; tone?: 'plain' | 'good' | 'bad'; minHeight?: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.card, tone === 'good' && styles.good, tone === 'bad' && styles.bad, minHeight ? { minHeight } : null]}>
      <ZenoAvatar size={34} />
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 10,
    marginTop: 6,
  },
  good: { borderColor: 'rgba(47, 158, 68, 0.7)', backgroundColor: 'rgba(47, 158, 68, 0.1)' },
  bad: { borderColor: 'rgba(220, 38, 38, 0.6)' },
  body: { flex: 1, gap: 4 },
}));
