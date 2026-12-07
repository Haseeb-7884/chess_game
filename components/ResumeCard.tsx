import { StyleSheet, Text, View } from 'react-native';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  title: string;
  subtitle: string;
  onPress: () => void;
};

/** "Pick up where you left off" card - used for an unfinished game vs the computer. */
export function ResumeCard({ title, subtitle, onPress }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <Tap style={styles.card} hoverStyle={styles.cardHover} onPress={onPress}>
      <View style={styles.icon}>
        <Icon name="play" color={colors.onAccent} size={18} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Icon name="chevronRight" size={18} />
    </Tap>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  card: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.gold(0.12),
    borderWidth: 1.5,
    borderColor: colors.gold(0.6),
    borderRadius: 16,
    padding: 14,
  },
  cardHover: { backgroundColor: colors.gold(0.2) },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  title: { color: colors.text, fontSize: 15, fontWeight: '800' },
  subtitle: { color: colors.inkText(0.6), fontSize: 12, marginTop: 2 },
}));
