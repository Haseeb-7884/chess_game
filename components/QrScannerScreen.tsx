import { useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { boardTheme, edge } from '../constants/theme';
import { parseJoinCode } from '../lib/links';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  onBack: () => void;
  onCode: (roomCode: string) => void;
};

export function QrScannerScreen({ onBack, onCode }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [permission, requestPermission] = useCameraPermissions();
  const [hint, setHint] = useState<string | null>(null);
  const handledRef = useRef(false);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function handleScanned(data: string) {
    if (handledRef.current) return;
    const code = parseJoinCode(data);
    if (code) {
      handledRef.current = true;
      onCode(code);
      return;
    }
    setHint("That QR code isn't a Chessverse invite.");
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setHint(null), 2500);
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
          <Icon name="chevronLeft" size={18} />
        </Tap>
        <Text style={styles.title}>Scan invite</Text>
      </View>

      {!permission ? (
        <View style={styles.center} />
      ) : !permission.granted ? (
        <View style={styles.center}>
          <Icon name="qr" size={48} color={colors.accentText} />
          <Text style={styles.message}>
            {permission.canAskAgain
              ? 'Chessverse will use your camera to scan a friend’s invite QR code. The picture is read on your phone only. It is not saved, recorded or sent anywhere.'
              : 'Camera access is turned off for Chessverse. To scan invites, allow the camera in your phone’s settings.'}
          </Text>
          {permission.canAskAgain ? (
            <>
              <Tap style={styles.button} onPress={requestPermission} accessibilityRole="button">
                <Text style={styles.buttonText}>Agree and continue</Text>
              </Tap>
              <Tap onPress={onBack} hitSlop={10} accessibilityRole="button">
                <Text style={styles.linkText}>Not now</Text>
              </Tap>
            </>
          ) : (
            <Tap style={styles.button} onPress={() => { Linking.openSettings().catch(() => {}); }} accessibilityRole="button">
              <Text style={styles.buttonText}>Open Settings</Text>
            </Tap>
          )}
        </View>
      ) : (
        <View style={styles.cameraWrap}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => handleScanned(data)}
          />
          <View pointerEvents="none" style={styles.frameWrap}>
            <View style={styles.frame} />
          </View>
          <View style={styles.hintBar}>
            <Text style={styles.hintText}>{hint ?? 'Point the camera at your friend’s Chessverse QR code'}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1, paddingHorizontal: edge.screen, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 21, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 24 },
  message: { color: colors.inkText(0.7), fontSize: 15, textAlign: 'center', lineHeight: 21 },
  button: { backgroundColor: colors.accent, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 },
  buttonText: { color: colors.onAccent, fontWeight: '800' },
  linkText: { color: colors.inkText(0.7), fontSize: 14, fontWeight: '700' },
  cameraWrap: { flex: 1, borderRadius: 20, overflow: 'hidden', marginBottom: 16, backgroundColor: '#000' },
  camera: { flex: 1 },
  frameWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  frame: {
    width: 230,
    height: 230,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: colors.accent,
  },
  hintBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(20, 18, 43, 0.82)',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  hintText: { color: boardTheme.light, textAlign: 'center', fontSize: 13, fontWeight: '600' },
}));
