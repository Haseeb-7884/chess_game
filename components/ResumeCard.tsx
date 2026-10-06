import { StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { Icon } from './Icon';
import { Tap } from './Tap';

type Props = {
  title: string;
  subtitle: string;
  onPress: () => void;
};

/** "Pick up where you left off" card - used for an unfinished game vs the computer. */
export function ResumeCard({ title, subtitle, onPress }: Props) {
  return (
    <Tap style={styles.card} hoverStyle={styles.cardHover} onPress={onPress}>
      <View style={styles.icon}>
        <Icon name="play" color={boardTheme.dark} size={18} />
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

const styles = StyleSheet.create({
  card: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(217, 164, 65, 0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(217, 164, 65, 0.6)',
    borderRadius: 16,
    padding: 14,
  },
  cardHover: { backgroundColor: 'rgba(217, 164, 65, 0.2)' },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: boardTheme.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  title: { color: boardTheme.light, fontSize: 15, fontWeight: '800' },
  subtitle: { color: boardTheme.light, opacity: 0.6, fontSize: 12, marginTop: 2 },
});
