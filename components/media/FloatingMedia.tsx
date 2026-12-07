// The floating voice & video overlay, used at every screen size - phones, tablets and desktop browsers (PDF: "floating
// camera bubble on the board, draggable, minimizable"). It sits above the game, never changes the board's size, can be
// dragged anywhere in the game area, shrinks to a small bubble and remembers its place on this device. Everything it shows comes from the
// same MediaSession as before; if this component misbehaves, MediaBoundary closes it and the game carries on.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { clampPoint, fractionsOf, placeAt, type Point, type Size } from '../../lib/media/bubbleLayout';
import { DEFAULT_BUBBLE, type BubblePrefs } from '../../lib/media/prefs';
import { DragGuardContext } from './mediaParts';
import { BUBBLE, MediaBubble, MediaWindow, WINDOW_W, type MediaFaceProps } from './MediaWindow';

type Props = MediaFaceProps & {
  /** The remembered position / size state from the device (undefined the first time). */
  initial?: BubblePrefs;
  /** Called after every drag and every minimize / expand, so the owner can save it. */
  onChange: (next: BubblePrefs) => void;
};

const webOnly = Platform.OS === 'web' ? ({ userSelect: 'none', touchAction: 'none', cursor: 'grab' } as object) : null;

export function FloatingMedia({ initial, onChange, ...face }: Props) {
  const [box, setBox] = useState<Size>({ w: 0, h: 0 });
  const [windowSize, setWindowSize] = useState<Size>({ w: WINDOW_W, h: 190 });
  const [bubble, setBubble] = useState<BubblePrefs>(initial ?? DEFAULT_BUBBLE);
  const item: Size = bubble.minimized ? { w: BUBBLE, h: BUBBLE } : windowSize;

  const pos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const cur = useRef<Point>({ x: 0, y: 0 });
  const start = useRef<Point>({ x: 0, y: 0 });
  // Where on the screen the finger first touched down: the window follows the finger from there, so it never lags
  // behind by the few pixels a drag has to travel before it counts as a drag.
  const grab = useRef<Point | null>(null);
  const dragging = useRef(false);
  const draggedAt = useRef(0);
  const geometry = useRef({ box, item });
  geometry.current = { box, item };
  const bubbleRef = useRef(bubble);
  bubbleRef.current = bubble;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const update = useCallback((next: BubblePrefs) => {
    bubbleRef.current = next;
    setBubble(next);
    onChangeRef.current(next);
  }, []);

  // Whenever the game area, the window size or the remembered fractions change, go to where they say.
  useEffect(() => {
    const p = placeAt(box, item, bubble);
    cur.current = p;
    pos.setValue(p);
  }, [box.w, box.h, item.w, item.h, bubble.fx, bubble.fy, pos]); // eslint-disable-line react-hooks/exhaustive-deps

  // True while a drag is on and for a moment after it ends: buttons ignore the click a browser sends after a drag.
  const guard = useCallback(() => dragging.current || Date.now() - draggedAt.current < 250, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(6)
        .onBegin((e) => {
          start.current = { ...cur.current };
          grab.current = Number.isFinite(e.absoluteX) && Number.isFinite(e.absoluteY) ? { x: e.absoluteX, y: e.absoluteY } : null;
        })
        .onStart(() => {
          dragging.current = true;
        })
        .onUpdate((e) => {
          const g = geometry.current;
          const from = grab.current;
          const dx = from && Number.isFinite(e.absoluteX) ? e.absoluteX - from.x : e.translationX;
          const dy = from && Number.isFinite(e.absoluteY) ? e.absoluteY - from.y : e.translationY;
          const p = clampPoint(g.box, g.item, { x: start.current.x + dx, y: start.current.y + dy });
          cur.current = p;
          pos.setValue(p);
        })
        .onEnd(() => {
          const g = geometry.current;
          update({ ...bubbleRef.current, ...fractionsOf(g.box, g.item, cur.current) });
        })
        .onFinalize(() => {
          if (dragging.current) {
            dragging.current = false;
            draggedAt.current = Date.now();
          }
        }),
    [pos, update],
  );

  function onBoxLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    setBox((prev) => (Math.abs(prev.w - width) < 1 && Math.abs(prev.h - height) < 1 ? prev : { w: width, h: height }));
  }
  function onWindowLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    setWindowSize((prev) => (Math.abs(prev.w - width) < 1 && Math.abs(prev.h - height) < 1 ? prev : { w: width, h: height }));
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={onBoxLayout}>
      <DragGuardContext.Provider value={guard}>
        <GestureDetector gesture={pan}>
          <Animated.View
            style={[styles.mover, webOnly, { opacity: box.w > 0 ? 1 : 0, transform: pos.getTranslateTransform() }]}
            accessibilityLabel={bubble.minimized ? 'Voice and video bubble' : 'Voice and video window'}
          >
            {bubble.minimized ? (
              <MediaBubble
                session={face.session}
                opponentName={face.opponentName}
                opponentInitial={face.opponentInitial}
                opponentColor={face.opponentColor}
                onExpand={() => update({ ...bubbleRef.current, minimized: false })}
              />
            ) : (
              <View onLayout={onWindowLayout}>
                <MediaWindow {...face} onMinimize={() => update({ ...bubbleRef.current, minimized: true })} />
              </View>
            )}
          </Animated.View>
        </GestureDetector>
      </DragGuardContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  mover: { position: 'absolute', left: 0, top: 0 },
});
