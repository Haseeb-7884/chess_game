import { Children, cloneElement, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useLayout } from '../lib/useLayout';

type Props = {
  children: ReactNode;
  /** The narrowest a column may get before the grid drops to fewer columns. */
  minItemWidth?: number;
  maxColumns?: number;
  gap?: number;
  /** Spacing between cards in the single-column (phone) layout, when it should differ from `gap`. */
  phoneGap?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * A list of cards that becomes a grid in the browser (as many columns as fit, up to `maxColumns`) and stays exactly the
 * single column it always was on phones, native and narrow browser windows. Cards in one row share the same height.
 */
export function ResponsiveGrid({ children, minItemWidth = 300, maxColumns = 3, gap = 12, phoneGap = gap, style }: Props) {
  const { shell } = useLayout();
  const [width, setWidth] = useState(0);

  if (!shell) return <View style={[{ gap: phoneGap }, style]}>{children}</View>;

  const columns = Math.max(1, Math.min(maxColumns, Math.floor((width + gap) / (minItemWidth + gap))));
  const itemWidth = columns > 0 && width > 0 ? Math.floor((width - gap * (columns - 1)) / columns) : 0;
  const onLayout = (e: LayoutChangeEvent) => {
    const next = Math.floor(e.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };

  return (
    <View onLayout={onLayout} style={[styles.row, { gap, opacity: width ? 1 : 0 }, style]}>
      {Children.toArray(children).map((child, i) => (
        <View key={isValidElement(child) && child.key != null ? String(child.key) : i} style={{ width: itemWidth || '100%' }}>
          {isValidElement(child) ? cloneElement(child as ReactElement<{ style?: StyleProp<ViewStyle> }>, { style: [(child.props as { style?: StyleProp<ViewStyle> }).style, styles.fill] }) : child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
  fill: { flexGrow: 1 },
});
