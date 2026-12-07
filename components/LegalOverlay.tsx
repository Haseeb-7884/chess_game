import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { edge } from '../constants/theme';
import { LEGAL_META, getLegalDoc, supportMailto, type LegalDocId } from '../constants/legal';
import { makeStyles, useTheme } from '../lib/theme';
import { Icon } from './Icon';
import { Tap } from './Tap';

type Props = {
  doc: LegalDocId;
  onClose: () => void;
  /** Open another legal text (the "Also read" links at the bottom). */
  onOpenDoc: (doc: LegalDocId) => void;
};

const ALSO_READ: { id: LegalDocId; label: string }[] = [
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms of Use' },
  { id: 'rules', label: 'Community Rules' },
];

/**
 * Full-screen reader for the Privacy Policy, Terms of Use, Community Rules and Credits. It is drawn on top of whatever
 * screen opened it (sign-up, About), so nothing the person typed is lost when they come back. The text itself lives in
 * constants/legal.json and is also published as web pages (tools/legal/generate.js).
 */
export function LegalOverlay({ doc, onClose, onOpenDoc }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const d = getLegalDoc(doc);
  const showUpdated = doc !== 'credits';
  // The overlay is drawn over the whole screen (it sits on top of the app's own safe-area padding), so it keeps clear of
  // the status bar and the phone's navigation bar itself.
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.overlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]} testID="legal-overlay">
      <View style={styles.column}>
        <View style={styles.header}>
          <Tap onPress={onClose} hitSlop={12} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Close" testID="legal-close">
            <Icon name="chevronLeft" size={18} />
          </Tap>
          <Text style={styles.title} accessibilityRole="header" testID="legal-title">
            {d.title}
          </Text>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          testID="legal-scroll"
        >
          {showUpdated ? <Text style={styles.updated}>Last updated {LEGAL_META.updated}</Text> : null}
          <Text style={styles.intro}>{d.intro}</Text>

          {d.sections.map((s) => (
            <View key={s.title} style={styles.section}>
              <Text style={styles.heading} accessibilityRole="header">
                {s.title}
              </Text>
              {s.body?.map((p, i) => (
                <Text key={`p${i}`} style={styles.para}>
                  {p}
                </Text>
              ))}
              {s.list?.map((item, i) => (
                <View key={`l${i}`} style={styles.bulletRow}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.bulletText}>{item}</Text>
                </View>
              ))}
            </View>
          ))}

          <Tap
            style={styles.mailRow}
            hoverStyle={styles.rowHover}
            onPress={() => Linking.openURL(supportMailto).catch(() => {})}
            accessibilityRole="link"
            accessibilityLabel={`Email ${LEGAL_META.supportEmail}`}
            testID="legal-mail"
          >
            <Icon name="send" color={colors.accentText} size={18} />
            <Text style={styles.mailText} selectable>
              {LEGAL_META.supportEmail}
            </Text>
          </Tap>

          <Text style={styles.alsoTitle}>Also read</Text>
          <View style={styles.alsoRow}>
            {ALSO_READ.filter((x) => x.id !== doc).map((x) => (
              <Tap
                key={x.id}
                style={styles.alsoChip}
                hoverStyle={styles.rowHover}
                onPress={() => onOpenDoc(x.id)}
                accessibilityRole="link"
                testID={`legal-also-${x.id}`}
              >
                <Text style={styles.alsoText}>{x.label}</Text>
              </Tap>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 50,
      backgroundColor: colors.bg,
      alignItems: 'center',
    },
    column: { flex: 1, width: '100%', maxWidth: 720, paddingHorizontal: edge.screen },
    header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 12, paddingBottom: 14 },
    backButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.ink(0.08),
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { flex: 1, color: colors.text, fontSize: 21, fontWeight: '800' },
    scroll: { flex: 1 },
    content: { paddingBottom: 40 },
    updated: { color: colors.inkText(0.55), fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 10 },
    intro: { color: colors.text, fontSize: 15, lineHeight: 23, marginBottom: 6 },
    section: { marginTop: 20 },
    heading: { color: colors.text, fontSize: 17, fontWeight: '800', marginBottom: 8 },
    para: { color: colors.inkText(0.85), fontSize: 14, lineHeight: 22, marginBottom: 8 },
    bulletRow: { flexDirection: 'row', gap: 10, marginBottom: 6, paddingRight: 4 },
    bullet: { color: colors.accentText, fontSize: 14, lineHeight: 22, fontWeight: '800' },
    bulletText: { flex: 1, color: colors.inkText(0.85), fontSize: 14, lineHeight: 22 },
    mailRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginTop: 26,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
    },
    mailText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '700' },
    rowHover: { backgroundColor: colors.surfaceAlt },
    alsoTitle: { color: colors.inkText(0.55), fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginTop: 24, marginBottom: 8 },
    alsoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    alsoChip: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingVertical: 9,
      paddingHorizontal: 14,
    },
    alsoText: { color: colors.accentText, fontSize: 13, fontWeight: '700' },
  })
);
