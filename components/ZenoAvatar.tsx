import { View } from 'react-native';
import { ChessMark } from './ChessMark';
import { useTheme } from '../lib/theme';

/** Zeno's face: the gold knight on a round dark badge. */
export function ZenoAvatar({ size = 32 }: { size?: number }) {
  const colors = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.bg,
        borderWidth: 1.5,
        borderColor: colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <ChessMark size={Math.round(size * 0.78)} framed={false} />
    </View>
  );
}
