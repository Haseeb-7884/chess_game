import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import app from '../app.json';
import { edge } from '../constants/theme';
import { LEGAL_META, supportMailto, type LegalDocId } from '../constants/legal';
import { makeStyles, useTheme } from '../lib/theme';
import { useLayout } from '../lib/useLayout';
import { ChessMark } from './ChessMark';
import { Icon } from './Icon';
import { ResponsiveGrid } from './ResponsiveGrid';
import { Tap } from './Tap';

type Props = {
  onBack: () => void;
  onOpenDoc: (doc: LegalDocId) => void;
  /** Only when signed in. */
  onDeleteAccount?: () => void;
};

const DOCS: { id: LegalDocId; label: string; icon: 'eye' | 'book' | 'flag' | 'sparkle' }[] = [
  { id: 'privacy', label: 'Privacy Policy', icon: 'eye' },
  { id: 'terms', label: 'Terms of Use', icon: 'book' },
  { id: 'rules', label: 'Community Rules', icon: 'flag' },
  { id: 'credits', label: 'Credits & licences', icon: 'sparkle' },
];

/** "About & legal": version, the legal texts, support contact and (signed in) account deletion. */
export function AboutScreen({ onBack, onOpenDoc, onDeleteAccount }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const { shell } = useLayout();
  const rowStyle = shell ? [styles.row, styles.rowWeb] : styles.row;
  const version = app.expo.version;

  return (
    <View style={[styles.container, shell && styles.containerWeb]}>
      <View style={styles.header}>
        <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Back" testID="about-back">
          <Icon name="chevronLeft" size={18} />
        </Tap>
        <Text style={styles.title} accessibilityRole="header">
          About & legal
        </Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.brand}>
        <ChessMark size={56} />
        <Text style={styles.appName}>{LEGAL_META.appName}</Text>
        <Text style={styles.version} testID="about-version">
          Version {version}
        </Text>
      </View>

      <ResponsiveGrid minItemWidth={340} maxColumns={2} gap={10} phoneGap={0} style={shell ? styles.gridWeb : undefined}>
      {DOCS.map((d) => (
        <Tap
          key={d.id}
          style={rowStyle}
          hoverStyle={styles.rowHover}
          onPress={() => onOpenDoc(d.id)}
          accessibilityRole="button"
          testID={`about-${d.id}`}
        >
          <Icon name={d.icon} color={colors.accentText} size={18} />
          <Text style={styles.rowText}>{d.label}</Text>
          <Icon name="chevronRight" size={16} />
        </Tap>
      ))}

      <Tap
        style={rowStyle}
        hoverStyle={styles.rowHover}
        onPress={() => Linking.openURL(supportMailto).catch(() => {})}
        accessibilityRole="link"
        testID="about-support"
      >
        <Icon name="send" color={colors.accentText} size={18} />
        <View style={styles.rowCol}>
          <Text style={styles.rowText}>Contact support</Text>
          <Text style={styles.rowSub} selectable>
            {LEGAL_META.supportEmail}
          </Text>
        </View>
        <Icon name="chevronRight" size={16} />
      </Tap>
      </ResponsiveGrid>

      {!shell && <View style={styles.spacer} />}

      {onDeleteAccount ? (
        <Tap style={[styles.deleteRow, shell && styles.deleteRowWeb]} hoverStyle={styles.rowHover} onPress={onDeleteAccount} accessibilityRole="button" testID="about-delete">
          <Icon name="close" color={colors.dl('#FF8A80', '#B91C1C')} size={18} />
          <Text style={styles.deleteText}>Delete account</Text>
        </Tap>
      ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, paddingHorizontal: edge.screen, paddingTop: 8 },
    containerWeb: { width: '100%', maxWidth: 820, alignSelf: 'center' },
    gridWeb: { marginTop: 10 },
    rowWeb: { marginTop: 0 },
    deleteRowWeb: { alignSelf: 'flex-start', paddingHorizontal: 28, marginTop: 28 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20 },
    backButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.ink(0.08),
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { color: colors.text, fontSize: 21, fontWeight: '800' },
    scroll: { flex: 1 },
    scrollContent: { flexGrow: 1, paddingBottom: 8 },
    brand: { alignItems: 'center', gap: 6, marginBottom: 18 },
    appName: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: 1 },
    version: { color: colors.inkText(0.55), fontSize: 13 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 16,
      marginTop: 10,
    },
    rowHover: { backgroundColor: colors.surfaceAlt },
    rowText: { flex: 1, color: colors.text, fontWeight: '700', fontSize: 15 },
    rowCol: { flex: 1 },
    rowSub: { color: colors.inkText(0.6), fontSize: 12, marginTop: 2 },
    spacer: { flex: 1, minHeight: 16 },
    deleteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderWidth: 1,
      borderColor: colors.dl('#FF8A80', '#B91C1C'),
      borderRadius: 12,
      paddingVertical: 14,
      marginBottom: 24,
    },
    deleteText: { color: colors.dl('#FF8A80', '#B91C1C'), fontWeight: '800', fontSize: 15 },
  })
);
