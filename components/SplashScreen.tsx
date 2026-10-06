import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { Icon } from './Icon';

export function SplashScreen() {
  return (
    <View style={styles.container}>
      <View style={styles.badge}>
        <Icon name="crown" color={boardTheme.selected} size={48} />
      </View>
      <Text style={styles.title}>Chessverse</Text>
      <Text style={styles.tagline}>Your Move.</Text>
      <ActivityIndicator color={boardTheme.selected} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: boardTheme.background, gap: 10 },
  badge: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: 'rgba(217, 164, 65, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  title: { color: boardTheme.light, fontSize: 28, fontWeight: '800', letterSpacing: 0.5 },
  tagline: { color: boardTheme.light, opacity: 0.5, fontSize: 14 },
  spinner: { marginTop: 24 },
});
