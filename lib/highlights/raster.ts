// Web only: turns the card's SVG string into a PNG (an image file the browser can share, download or copy).
// Drawn through a <canvas>, so no extra library is needed. Never called on the phone apps (see capture.ts).

export function canRasterize(): boolean {
  return typeof document !== 'undefined' && typeof Image !== 'undefined';
}

export async function svgToPngBlob(svg: string, width: number, height: number): Promise<Blob> {
  if (!canRasterize()) throw new Error('Pictures can only be made in a browser here');
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('The card could not be drawn'));
    img.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The card could not be drawn');
  ctx.drawImage(img, 0, 0, width, height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be saved'))), 'image/png');
  });
}
