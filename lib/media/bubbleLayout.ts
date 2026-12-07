// Pure geometry for the floating voice & video window: where it sits inside the game screen, and how a drag turns
// back into a remembered position. The position is stored as two fractions (0 = left / top edge, 1 = right / bottom
// edge) so it still makes sense after a rotation or when the window turns into the small bubble.

export const MARGIN = 8;

export type Size = { w: number; h: number };
export type Point = { x: number; y: number };
export type Frac = { fx: number; fy: number };

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** How far (px) the item can travel along one axis inside the box, keeping `margin` free on both sides. */
export function travel(box: number, item: number, margin = MARGIN): number {
  return Math.max(0, box - item - 2 * margin);
}

/** Top-left corner for an item with the given fractions. */
export function placeAt(box: Size, item: Size, f: Frac, margin = MARGIN): Point {
  return {
    x: margin + clamp01(f.fx) * travel(box.w, item.w, margin),
    y: margin + clamp01(f.fy) * travel(box.h, item.h, margin),
  };
}

/** Keeps a dragged top-left corner inside the box. */
export function clampPoint(box: Size, item: Size, p: Point, margin = MARGIN): Point {
  return {
    x: Math.min(margin + travel(box.w, item.w, margin), Math.max(margin, p.x)),
    y: Math.min(margin + travel(box.h, item.h, margin), Math.max(margin, p.y)),
  };
}

/** The fractions that describe a top-left corner (after clamping). */
export function fractionsOf(box: Size, item: Size, p: Point, margin = MARGIN): Frac {
  const c = clampPoint(box, item, p, margin);
  const tx = travel(box.w, item.w, margin);
  const ty = travel(box.h, item.h, margin);
  return { fx: tx === 0 ? 0 : clamp01((c.x - margin) / tx), fy: ty === 0 ? 0 : clamp01((c.y - margin) / ty) };
}
