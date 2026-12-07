import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { ChessMark } from './ChessMark';

const isWeb = Platform.OS === 'web';

export function SplashScreen() {
  const pop = useRef(new Animated.Value(isWeb ? 1 : 0)).current;
  useEffect(() => {
    if (isWeb) return;
    Animated.timing(pop, { toValue: 1, duration: 520, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [pop]);

  // Browser: the original intro screen, with just the new knight icon.
  if (isWeb) {
    return (
      <View style={styles.container}>
        <View style={styles.webBadge}>
          <ChessMark size={64} framed={false} />
        </View>
        <Text style={styles.webTitle}>Chessverse</Text>
        <Text style={styles.webTagline}>Your Move.</Text>
        <ActivityIndicator color={boardTheme.selected} style={styles.spinner} />
      </View>
    );
  }

  // Phone app: the full app-icon tile.
  return (
    <View style={styles.container}>
      <Animated.View style={{ opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
        <ChessMark size={132} />
      </Animated.View>
      <Text style={styles.title}>Chessverse</Text>
      <Text style={styles.tagline}>YOUR MOVE.</Text>
      <ActivityIndicator color={boardTheme.selected} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: boardTheme.background, gap: 8 },
  title: { color: boardTheme.light, fontSize: 30, fontWeight: '800', letterSpacing: 0.5, marginTop: 18 },
  tagline: { color: boardTheme.selected, opacity: 0.8, fontSize: 12, fontWeight: '800', letterSpacing: 3 },
  spinner: { marginTop: 24 },
  // Original browser splash
  webBadge: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: 'rgba(217, 164, 65, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  webTitle: { color: boardTheme.light, fontSize: 28, fontWeight: '800', letterSpacing: 0.5 },
  webTagline: { color: boardTheme.light, opacity: 0.5, fontSize: 14 },
});
