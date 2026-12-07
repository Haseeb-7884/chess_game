import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import type { PermissionKind } from '../../lib/media/types';
import { makeStyles, useTheme } from '../../lib/theme';

const kindName = (k: PermissionKind) => (k === 'camera' ? 'camera' : 'microphone');

type PermissionDialogProps = {
  kind: PermissionKind;
  /** rationale = our own "why" screen before the system dialog; settings = the OS will no longer ask. */
  type: 'rationale' | 'settings';
  opponentName: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * The short explanation shown BEFORE the system permission dialog (Google Play and Apple both expect the reason to be
 * clear and in context), or - when the phone will not show its dialog any more - a shortcut to Settings.
 */
export function PermissionDialog({ kind, type, opponentName, onCancel, onConfirm }: PermissionDialogProps) {
  const colors = useTheme();
  const styles = useStyles();
  const name = kindName(kind);
  let title: string;
  let message: string;
  let confirm: string;
  if (type === 'rationale') {
    title = kind === 'camera' ? 'Show your camera?' : 'Turn on your microphone?';
    // Google Play's prominent-disclosure rule, shown right before the system dialog: what is used, why, who receives it,
    // that it is not kept, and a clear choice (Agree and continue / Not now). Leaving the dialog is never a "yes".
    message =
      kind === 'camera'
        ? `Chessverse will use your camera to send live video to ${opponentName} during this game. The video travels through LiveKit, our video service, and only while your camera is on. Chessverse does not record or store it. You can turn the camera off at any time.`
        : `Chessverse will use your microphone to send your voice to ${opponentName} during this game. The sound travels through LiveKit, our voice service, and only while your microphone is on. Chessverse does not record or store it. You can turn the microphone off at any time.`;
    confirm = 'Agree and continue';
  } else {
    title = `The ${name} is blocked`;
    if (Platform.OS === 'web') {
      message = `Your browser is blocking ${name} access for this site. You can still play and send reactions. To use the ${name}, click the lock icon next to the address bar, allow the ${name}, then tap the ${name} button again.`;
      confirm = 'Got it';
    } else {
      message = `You turned off ${name} access for Chessverse in your phone’s Settings. You can still play and send reactions. To use the ${name}, allow it in Settings.`;
      confirm = 'Open Settings';
    }
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Icon name={kind === 'camera' ? 'video' : 'mic'} size={36} color={colors.accentText} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.row}>
            <Tap style={styles.outline} onPress={onCancel} hitSlop={6} accessibilityRole="button">
              <Text style={styles.outlineText}>Not now</Text>
            </Tap>
            <Tap style={styles.solid} onPress={onConfirm} hitSlop={6} accessibilityRole="button">
              <Text style={styles.solidText}>{confirm}</Text>
            </Tap>
          </View>
        </View>
      </View>
    </Modal>
  );
}

type MenuProps = {
  opponentName: string;
  remoteMuted: boolean;
  blocked: boolean;
  canBlock: boolean;
  canReport: boolean;
  onToggleMute: () => void;
  onToggleBlock: () => void;
  onReport: () => void;
  onTurnOff: () => void;
  onClose: () => void;
};

export function MediaMenu({ opponentName, remoteMuted, blocked, canBlock, canReport, onToggleMute, onToggleBlock, onReport, onTurnOff, onClose }: MenuProps) {
  const styles = useStyles();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Voice & video</Text>
          <View style={styles.list}>
            <MenuItem
              icon={remoteMuted ? 'volumeOff' : 'volumeOn'}
              label={remoteMuted ? `Unmute ${opponentName}` : `Mute ${opponentName}’s sound`}
              onPress={() => {
                onToggleMute();
                onClose();
              }}
            />
            {canBlock && (
              <MenuItem
                icon="eyeOff"
                label={blocked ? `Unblock ${opponentName}` : `Block ${opponentName}’s video & voice`}
                onPress={() => {
                  onToggleBlock();
                  onClose();
                }}
              />
            )}
            {canReport && <MenuItem icon="flag" label={`Report ${opponentName}`} onPress={onReport} testID="media-menu-report" />}
            <MenuItem
              icon="close"
              label="Turn off voice & video chat"
              onPress={() => {
                onTurnOff();
                onClose();
              }}
            />
          </View>
          <Tap style={styles.outlineWide} onPress={onClose} hitSlop={6} accessibilityRole="button">
            <Text style={styles.outlineText}>Close</Text>
          </Tap>
        </View>
      </View>
    </Modal>
  );
}

function MenuItem({ icon, label, onPress, testID }: { icon: 'volumeOn' | 'volumeOff' | 'eyeOff' | 'close' | 'flag'; label: string; onPress: () => void; testID?: string }) {
  const styles = useStyles();
  return (
    <Tap style={styles.item} onPress={onPress} accessibilityRole="button" testID={testID}>
      <Icon name={icon} size={20} />
      <Text style={styles.itemText}>{label}</Text>
    </Tap>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 24,
    paddingHorizontal: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  message: { color: colors.inkText(0.75), fontSize: 14, lineHeight: 20, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10, marginTop: 8, width: '100%' },
  outline: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  outlineWide: {
    width: '100%',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  outlineText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  solid: { flex: 1, backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  solidText: { color: colors.onAccent, fontWeight: '800', fontSize: 15, textAlign: 'center' },
  list: { width: '100%', gap: 4, marginTop: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 12 },
  itemText: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
}));
