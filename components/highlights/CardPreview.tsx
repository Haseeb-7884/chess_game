import { forwardRef, useMemo } from 'react';
import { Image, Platform, StyleSheet, View, type ViewInstance } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { makeStyles, useTheme } from '../../lib/theme';

type Props = { svg: string; width: number; height: number; label: string };

/**
 * The card exactly as it will be shared. Browser: the SVG as an image (the very same drawing the PNG is made from).
 * Phone: react-native-svg draws it, and the inner view is what react-native-view-shot photographs for the share sheet,
 * so the ref goes on that square-cornered inner view (rounded corners would become transparent corners in the picture).
 */
export const CardPreview = forwardRef<ViewInstance, Props>(function CardPreview({ svg, width, height, label }, ref) {
  const colors = useTheme();
  const styles = useStyles();
  const uri = useMemo(() => (Platform.OS === 'web' ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : ''), [svg]);
  return (
    <View style={[styles.frame, { width, height }]} testID="highlight-preview">
      <View ref={ref} collapsable={false} style={{ width, height, backgroundColor: colors.bg }}>
        {Platform.OS === 'web' ? (
          <Image source={{ uri }} style={{ width, height }} accessibilityLabel={label} resizeMode="stretch" />
        ) : (
          <SvgXml xml={svg} width={width} height={height} accessibilityLabel={label} />
        )}
      </View>
    </View>
  );
});

const useStyles = makeStyles((colors) => StyleSheet.create({
  frame: { borderRadius: 14, overflow: 'hidden', alignSelf: 'center' },
}));
