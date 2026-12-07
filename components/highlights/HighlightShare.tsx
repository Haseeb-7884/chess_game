import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReplayTarget } from '../../lib/history';
import { parseMoves } from '../../lib/moves';
import { CARD_SIZES, buildCardSvg, type CardFormat } from '../../lib/highlights/cardSvg';
import { captionFor, displayHost, fileNameFor, sentenceCase, taggedLink, whatsappUrl, xUrl, type ShareTarget } from '../../lib/highlights/caption';
import { captureCardFile, shareCardFile } from '../../lib/highlights/capture';
import { svgToPngBlob } from '../../lib/highlights/raster';
import { canShareFileWeb, copyText, downloadBlob, openExternal, shareBlobWeb, shareTextNative, siteBase } from '../../lib/highlights/share';
import { recordShare } from '../../lib/highlights/track';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import { CardPreview } from './CardPreview';
import { useMoments } from './useMoments';
import { makeStyles, useTheme } from '../../lib/theme';

type Props = {
  target: ReplayTarget;
  /** From the replay screen: the move the player is looking at (the card can start there). */
  initialPly?: number;
  /** 'outline' matches the result screen's secondary buttons; 'solid' is the gold primary look. */
  variant?: 'outline' | 'solid';
  label?: string;
};

/** "Share highlight": a button that opens the highlight sheet. Hidden for games too short to have anything to show. */
export function HighlightShareButton({ target, initialPly, variant = 'outline', label = 'Share highlight' }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const enough = useMemo(() => parseMoves(target.pgn).length >= 2, [target.pgn]);
  if (!enough) return null;
  const solid = variant === 'solid';
  return (
    <>
      <Tap
        style={solid ? styles.openSolid : styles.openOutline}
        onPress={() => setOpen(true)}
        hitSlop={6}
        accessibilityRole="button"
        testID="highlight-open"
      >
        <Icon name="share" size={16} color={solid ? colors.onAccent : colors.text} />
        <Text style={[styles.openText, solid && styles.openTextSolid]}>{label}</Text>
      </Tap>
      {open && <HighlightSheet target={target} initialPly={initialPly} onClose={() => setOpen(false)} />}
    </>
  );
}

function HighlightSheet({ target, initialPly, onClose }: { target: ReplayTarget; initialPly?: number; onClose: () => void }) {
  const colors = useTheme();
  const styles = useStyles();
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { moments, searching, startId } = useMoments({ pgn: target.pgn, me: target.myColor, initialPly, active: true });
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [format, setFormat] = useState<CardFormat>('post');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [blobFailed, setBlobFailed] = useState(false);
  const previewRef = useRef<ViewInstance>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const moment = moments.find((m) => m.id === (pickedId ?? startId)) ?? moments[0];
  const base = siteBase();

  const svg = useMemo(
    () =>
      moment
        ? buildCardSvg({
            fen: moment.fen,
            from: moment.from,
            to: moment.to,
            alertSquare: moment.alertSquare,
            alert: moment.alert,
            headline: moment.headline,
            detail: moment.detail,
            whiteName: target.whiteName,
            blackName: target.blackName,
            whiteRating: target.whiteRating,
            blackRating: target.blackRating,
            result: target.result,
            orientation: target.myColor,
            format,
            linkText: displayHost(base),
          })
        : '',
    [moment, target, format, base]
  );

  // Browser: draw the PNG as soon as the card changes, so "Share image" can hand it over the instant it is pressed (the Web
  // Share API only works straight from a tap, which is too short a window to also draw the picture).
  useEffect(() => {
    if (Platform.OS !== 'web' || !svg) return;
    let stale = false;
    setBlob(null);
    setBlobFailed(false);
    const size = CARD_SIZES[format];
    svgToPngBlob(svg, size.w, size.h)
      .then((b) => {
        if (!stale) setBlob(b);
      })
      .catch(() => {
        if (!stale) setBlobFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [svg, format]);

  const track = useCallback(
    (t: ShareTarget) => {
      if (moment) void recordShare(t, moment.kind, format);
    },
    [moment, format]
  );
  const say = (text: string | null) => {
    if (mounted.current) setNote(text);
  };

  if (!moment) return null;

  const size = CARD_SIZES[format];
  const maxW = Math.min(winW - 64, 360);
  const maxH = Math.max(220, winH * (format === 'story' ? 0.5 : 0.46));
  const previewW = Math.floor(Math.min(maxW, maxH * (size.w / size.h)));
  const previewH = Math.floor(previewW * (size.h / size.w));
  const isWeb = Platform.OS === 'web';
  const wide = winW >= 700;
  const fileName = fileNameFor(moment, format);

  async function onShareImage() {
    if (busy || !moment) return;
    setBusy(true);
    say(null);
    const caption = captionFor(moment, taggedLink(base, 'system'));
    try {
      if (isWeb) {
        if (!blob) {
          say(blobFailed ? 'This browser could not draw the picture.' : 'Still drawing the picture - try again in a second.');
          return;
        }
        const r = await shareBlobWeb(blob, fileName, caption);
        if (r === 'shared') {
          track('system');
          say('Shared!');
        } else if (r !== 'cancelled') {
          // No file sharing here (most desktop browsers): save the picture and put the caption on the clipboard.
          downloadBlob(blob, fileName);
          const copied = await copyText(caption);
          track('download');
          say(copied ? 'Picture saved and caption copied. Post it on Instagram, TikTok, X or anywhere.' : 'Picture saved. Post it on Instagram, TikTok, X or anywhere.');
        }
      } else {
        try {
          const uri = await captureCardFile(previewRef);
          const r = await shareCardFile(uri);
          if (r === 'unavailable') throw new Error('unavailable');
          track('system');
        } catch {
          // Older app build or no sharing on this device: share the words and the link instead.
          const r = await shareTextNative(caption);
          if (r === 'shared') {
            track('system');
            say('Shared the caption and link. Update the app to share the picture too.');
          } else if (r === 'failed') {
            say('Could not open sharing on this device.');
          }
        }
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function onWhatsApp() {
    const ok = await openExternal(whatsappUrl(captionFor(moment, taggedLink(base, 'whatsapp'))));
    if (ok) {
      track('whatsapp');
      say('WhatsApp opened with your caption. To post the picture itself, use Share image and choose WhatsApp.');
    } else say('Could not open WhatsApp.');
  }

  async function onX() {
    const ok = await openExternal(xUrl(moment, taggedLink(base, 'x')));
    if (ok) {
      track('x');
      say('X opened with your caption. To post the picture itself, use Share image and choose X.');
    } else say('Could not open X.');
  }

  async function onCopy() {
    const ok = await copyText(captionFor(moment, taggedLink(base, 'copy')));
    if (ok) track('copy');
    say(ok ? 'Caption copied.' : 'Could not copy.');
  }

  function onSave() {
    if (!blob) {
      say('Still drawing the picture - try again in a second.');
      return;
    }
    downloadBlob(blob, fileName);
    track('download');
    say('Picture saved.');
  }

  const webReady = !isWeb || !!blob;
  const webCanShare = isWeb && canShareFileWeb(blob, fileName);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, wide && styles.backdropWide]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, wide ? styles.sheetWide : null, { maxHeight: wide ? winH - 48 : winH * 0.94 - insets.top, paddingBottom: insets.bottom }]} testID="highlight-sheet">
          <View style={styles.titleRow}>
            <Text style={styles.title}>Share a highlight</Text>
            <Tap onPress={onClose} hitSlop={12} style={styles.closeButton} accessibilityLabel="Close" testID="highlight-close">
              <Icon name="close" size={16} color={colors.text} />
            </Tap>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <CardPreview
              ref={previewRef}
              svg={svg}
              width={previewW}
              height={previewH}
              label={`${sentenceCase(moment.headline)} ${moment.detail}`}
            />

            <View style={styles.formatRow}>
              {(['post', 'story'] as const).map((f) => (
                <Tap
                  key={f}
                  style={[styles.formatChip, format === f && styles.chipOn]}
                  onPress={() => setFormat(f)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: format === f }}
                  aria-checked={format === f}
                  testID={`highlight-format-${f}`}
                >
                  <Text style={[styles.chipText, format === f && styles.chipTextOn]}>{f === 'post' ? 'Post  4:5' : 'Story  9:16'}</Text>
                </Tap>
              ))}
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {moments.map((m) => (
                <Tap
                  key={m.id}
                  style={[styles.chip, m.id === moment.id && styles.chipOn]}
                  onPress={() => {
                    setPickedId(m.id);
                    setNote(null);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: m.id === moment.id }}
                  aria-checked={m.id === moment.id}
                  testID={`highlight-chip-${m.id}`}
                >
                  <Text style={[styles.chipText, m.id === moment.id && styles.chipTextOn]} numberOfLines={1}>
                    {sentenceCase(m.headline)}
                  </Text>
                </Tap>
              ))}
            </ScrollView>
            <View style={styles.searching}>
              {searching && (
                <View style={styles.searchingInner} testID="highlight-searching">
                  <ActivityIndicator size="small" color={colors.accentText} />
                  <Text style={styles.searchText}>Looking for more highlights…</Text>
                </View>
              )}
            </View>

            <Tap
              style={[styles.primary, (busy || !webReady) && styles.disabled]}
              onPress={onShareImage}
              disabled={busy || !webReady}
              accessibilityRole="button"
              testID="highlight-share"
            >
              {busy || !webReady ? <ActivityIndicator color={colors.onAccent} /> : <Icon name="share" size={18} color={colors.onAccent} />}
              <Text style={styles.primaryText}>{isWeb && blob && !webCanShare ? 'Save image & copy caption' : 'Share image'}</Text>
            </Tap>

            <View style={styles.row}>
              <Tap style={styles.secondary} onPress={onWhatsApp} accessibilityRole="button" testID="highlight-whatsapp">
                <Text style={styles.secondaryText}>WhatsApp</Text>
              </Tap>
              <Tap style={styles.secondary} onPress={onX} accessibilityRole="button" testID="highlight-x">
                <Text style={styles.secondaryText}>X</Text>
              </Tap>
              {isWeb && (
                <Tap style={styles.secondary} onPress={onCopy} accessibilityRole="button" testID="highlight-copy">
                  <Text style={styles.secondaryText}>Copy caption</Text>
                </Tap>
              )}
              {webCanShare && (
                <Tap style={styles.secondary} onPress={onSave} accessibilityRole="button" testID="highlight-save">
                  <Text style={styles.secondaryText}>Save image</Text>
                </Tap>
              )}
            </View>

            {note ? (
              <Text style={styles.note} testID="highlight-note" accessibilityLiveRegion="polite">
                {note}
              </Text>
            ) : (
              <Text style={styles.hint}>
                {isWeb
                  ? 'On a phone, Share image opens your share sheet (WhatsApp status, Instagram, TikTok, X). On a computer it saves the picture.'
                  : 'Tap Share image, then pick WhatsApp status, Instagram, TikTok, X or any app.'}
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  openOutline: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.ink(0.3),
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 12,
  },
  openSolid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  openText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  openTextSolid: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
  backdrop: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end', alignItems: 'center' },
  backdropWide: { justifyContent: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingTop: 16,
  },
  sheetWide: { borderRadius: 22 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 10 },
  title: { color: colors.text, fontSize: 19, fontWeight: '800' },
  closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingBottom: 28, gap: 14 },
  formatRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  formatChip: { borderWidth: 1.5, borderColor: colors.ink(0.25), borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  chips: { gap: 8, alignItems: 'center', paddingRight: 8 },
  chip: { borderWidth: 1.5, borderColor: colors.ink(0.25), borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontWeight: '700', fontSize: 13 },
  chipTextOn: { color: colors.onAccent },
  searching: { minHeight: 20, alignItems: 'center', justifyContent: 'center', marginTop: -6 },
  searchingInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  searchText: { color: colors.inkText(0.6), fontSize: 12 },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
  },
  primaryText: { color: colors.onAccent, fontWeight: '800', fontSize: 16 },
  disabled: { opacity: 0.55 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  secondary: {
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.ink(0.3),
    borderRadius: 14,
    paddingVertical: 12,
  },
  secondaryText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  note: { color: colors.accentText, fontSize: 13, textAlign: 'center', lineHeight: 18 },
  hint: { color: colors.inkText(0.55), fontSize: 12, textAlign: 'center', lineHeight: 17 },
}));
