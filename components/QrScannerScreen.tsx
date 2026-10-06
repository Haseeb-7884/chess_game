import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { boardTheme } from '../constants/theme';
import { parseJoinCode } from '../lib/links';
import { Icon } from './Icon';

type Props = {
  onBack: () => void;
  onCode: (roomCode: string) => void;
};

export function QrScannerScreen({ onBack, onCode }: Props) {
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
        <Pressable onPress={onBack} hitSlop={12} style={styles.backButton}>
          <Icon name="chevronLeft" size={18} />
        </Pressable>
        <Text style={styles.title}>Scan invite</Text>
      </View>

      {!permission ? (
        <View style={styles.center} />
      ) : !permission.granted ? (
        <View style={styles.center}>
          <Icon name="qr" size={48} color={boardTheme.selected} />
          <Text style={styles.message}>
            {permission.canAskAgain
              ? 'Chessverse needs camera access to scan a friend’s invite QR code.'
              : 'Camera access is turned off. Enable it for Chessverse in your phone’s settings to scan invites.'}
          </Text>
          {permission.canAskAgain && (
            <Pressable style={styles.button} onPress={requestPermission}>
              <Text style={styles.buttonText}>Allow camera</Text>
            </Pressable>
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

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: boardTheme.light, fontSize: 21, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 24 },
  message: { color: boardTheme.light, opacity: 0.7, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  button: { backgroundColor: boardTheme.selected, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 },
  buttonText: { color: boardTheme.dark, fontWeight: '800' },
  cameraWrap: { flex: 1, borderRadius: 20, overflow: 'hidden', marginBottom: 16, backgroundColor: '#000' },
  camera: { flex: 1 },
  frameWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  frame: {
    width: 230,
    height: 230,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: boardTheme.selected,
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
});
