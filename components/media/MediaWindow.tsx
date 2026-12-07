// The two faces of the floating voice & video overlay (phones, tablets and desktop browsers alike): the compact WINDOW
// (opponent video with your own picture inset, the buttons, status row) and the small round BUBBLE it can shrink to.
// Drag + minimize live in FloatingMedia.tsx; the behaviour (permissions, toggles) comes from the MediaSession.
import { useContext } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MediaSession } from '../../lib/media/session';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import { Avatar, Bars, Control, DragGuardContext, LIVE_GREEN, Tag, statusLine } from './mediaParts';
import { MediaOverlays, useMediaActions } from './useMediaActions';
import { useMediaState } from './useMediaState';
import { VideoSurface } from './VideoSurface';
import { makeStyles, useTheme } from '../../lib/theme';

export const WINDOW_W = 208;
export const BUBBLE = 60;

export type MediaFaceProps = {
  session: MediaSession;
  gameId?: string | null;
  opponentId?: string | null;
  opponentName: string;
  opponentInitial: string;
  opponentColor?: string | null;
  selfInitial: string;
  selfColor?: string | null;
};

export function MediaWindow({
  session,
  gameId,
  opponentId,
  opponentName,
  opponentInitial,
  opponentColor,
  selfInitial,
  selfColor,
  onMinimize,
}: MediaFaceProps & { onMinimize: () => void }) {
  const styles = useStyles();
  const s = useMediaState(session);
  const actions = useMediaActions(session, opponentId, gameId);
  const dragged = useContext(DragGuardContext);
  const blocked = session.isBlocked();

  const remoteVideo = s.watching ? session.getVideo('remote') : null;
  const localVideo = s.cameraLive ? session.getVideo('local') : null;
  const connected = s.phase === 'connected';
  const guarded = (fn: () => void) => () => {
    if (!dragged()) fn();
  };

  if (!s.standby) {
    return (
      <View style={[styles.window, styles.offWindow]}>
        <Text style={styles.offText}>Voice & video chat is off on this device.</Text>
        <Tap style={styles.turnOn} onPress={guarded(actions.turnOn)} accessibilityRole="button">
          <Text style={styles.turnOnText}>Turn on</Text>
        </Tap>
      </View>
    );
  }

  const cameraBusy = s.wantCamera && !s.cameraLive;
  const status = statusLine(s, opponentName, blocked);
  const canRetry = s.phase === 'idle' && s.standby;

  return (
    <View style={styles.window}>
      <View style={styles.video}>
        {/* Opponent fills the picture. A tap toggles Watch; a drag moves the whole window. */}
        <Tap
          style={[styles.fill, s.remote.speaking && styles.speaking]}
          pressScale={1}
          onPress={guarded(() => !blocked && s.remote.present && session.setWatching(!s.watching))}
          accessibilityRole="button"
          accessibilityLabel={s.watching ? `Stop watching ${opponentName}` : `Watch ${opponentName}`}
        >
          {remoteVideo ? (
            <VideoSurface key={remoteVideo.key} handle={remoteVideo} />
          ) : (
            <Avatar letter={opponentInitial} color={opponentColor} live={s.remote.cameraOn || s.remote.micOn} size={46} />
          )}
        </Tap>
        <Tag style={styles.nameTag}>{opponentName}</Tag>

        {/* Me: small inset in the corner, like a video call */}
        <View style={styles.self}>
          {localVideo ? <VideoSurface key={localVideo.key} handle={localVideo} /> : <Avatar letter={selfInitial} color={selfColor} live={false} dim size={28} />}
        </View>

        {/* Drag hint, minimize button, connection bars */}
        <View style={styles.grip} pointerEvents="none">
          <View style={styles.gripPill} />
        </View>
        <Tap
          style={styles.minimize}
          onPress={guarded(onMinimize)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Minimize voice and video"
        >
          <Icon name="minimize" size={14} color="#F0EAD6" />
        </Tap>
        <View style={styles.bars} pointerEvents="none">
          <Bars bars={connected ? s.bars : 0} off={!connected} />
        </View>
      </View>

      <View style={styles.controls}>
        <Control
          icon={s.wantMic ? 'mic' : 'micOff'}
          active={s.wantMic}
          busy={s.wantMic && !s.micLive}
          label={s.wantMic ? 'Turn microphone off' : 'Turn microphone on'}
          onPress={() => actions.onToggle('microphone')}
        />
        <Control
          icon={s.wantCamera ? 'video' : 'videoOff'}
          active={s.wantCamera}
          busy={cameraBusy}
          label={s.wantCamera ? 'Turn camera off' : 'Turn camera on'}
          onPress={() => actions.onToggle('camera')}
        />
        <Control
          icon={s.watching ? 'eye' : 'eyeOff'}
          active={s.watching}
          disabled={blocked || !s.remote.present}
          label={s.watching ? `Stop watching ${opponentName}` : `Watch and listen to ${opponentName}`}
          onPress={() => session.setWatching(!s.watching)}
        />
        <Control icon="more" active={false} label="More options" onPress={() => actions.setMenu(true)} />
      </View>

      <Tap
        style={styles.statusTap}
        onPress={canRetry ? guarded(() => session.retry()) : undefined}
        pressScale={1}
        disabled={!canRetry}
        accessibilityRole={canRetry ? 'button' : 'text'}
      >
        <Text style={styles.status} numberOfLines={2}>
          {status}
        </Text>
      </Tap>

      <MediaOverlays actions={actions} opponentName={opponentName} canBlock={!!opponentId} remoteMuted={s.remoteAudioMuted} blocked={blocked} />
    </View>
  );
}

export function MediaBubble({
  session,
  opponentName,
  opponentInitial,
  opponentColor,
  onExpand,
}: Pick<MediaFaceProps, 'session' | 'opponentName' | 'opponentInitial' | 'opponentColor'> & { onExpand: () => void }) {
  const colors = useTheme();
  const styles = useStyles();
  const s = useMediaState(session);
  const dragged = useContext(DragGuardContext);
  const remoteVideo = s.watching && s.standby ? session.getVideo('remote') : null;

  const theirs = s.remote.cameraOn || s.remote.micOn;
  const mine = s.cameraLive || s.micLive;
  const trouble = s.phase === 'connecting' || s.phase === 'reconnecting' || s.phase === 'idle';
  const ring = s.remote.speaking ? colors.accent : theirs ? LIVE_GREEN : mine ? colors.accent : colors.ink(0.28);

  return (
    <Tap
      style={[styles.bubble, { borderColor: ring }]}
      pressScale={0.94}
      onPress={() => {
        if (!dragged()) onExpand();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Open voice and video window${theirs ? ` — ${opponentName} is live` : ''}`}
    >
      {!s.standby ? (
        <Icon name="videoOff" size={24} />
      ) : remoteVideo ? (
        <VideoSurface key={remoteVideo.key} handle={remoteVideo} />
      ) : (
        <Avatar letter={opponentInitial} color={opponentColor} live={false} size={38} />
      )}
      {s.standby && (trouble || mine) && <View style={[styles.bubbleDot, { backgroundColor: trouble ? '#E0A030' : colors.accent }]} />}
    </Tap>
  );
}

const VIDEO_H = 96;

const useStyles = makeStyles((colors) => StyleSheet.create({
  window: {
    width: WINDOW_W,
    padding: 8,
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  offWindow: { alignItems: 'center', gap: 10, paddingVertical: 14 },
  offText: { color: colors.inkText(0.75), fontSize: 13, fontWeight: '600', textAlign: 'center' },
  turnOn: { backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 22 },
  turnOnText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
  video: { height: VIDEO_H, borderRadius: 12, overflow: 'hidden', backgroundColor: '#17142F' },
  fill: { flex: 1, borderWidth: 2, borderColor: 'transparent', borderRadius: 12, overflow: 'hidden' },
  speaking: { borderColor: colors.accent },
  nameTag: { right: 62 },
  self: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 44,
    height: 58,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.ink(0.35),
  },
  grip: { position: 'absolute', top: 5, left: 0, right: 0, alignItems: 'center' },
  gripPill: { width: 30, height: 4, borderRadius: 2, backgroundColor: 'rgba(240, 234, 214, 0.5)' },
  minimize: {
    position: 'absolute',
    left: 6,
    top: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(20, 18, 43, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bars: { position: 'absolute', right: 6, top: 6, padding: 4, borderRadius: 8, backgroundColor: 'rgba(20, 18, 43, 0.62)' },
  controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusTap: { minHeight: 30, justifyContent: 'center', paddingHorizontal: 2 },
  status: { color: colors.inkText(0.8), fontSize: 11, lineHeight: 14 },
  bubble: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: BUBBLE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 3,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 12,
  },
  bubbleDot: { position: 'absolute', right: 6, bottom: 6, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.surface },
}));
