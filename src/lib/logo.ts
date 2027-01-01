/** Sous cette clarté moyenne, sur 255, un logo se perd dans le fond presque noir. */
const DARK = 52;
const SEEN = 24;

/** Le cadre de ce qui se voit, à partir des pixels rouge, vert, bleu, opacité. `null` : vide, ou trop sombre. */
export function logoBox(pixels: ArrayLike<number>, width: number) {
  let [left, top, right, bottom] = [width, Infinity, -1, -1];
  let [light, weight] = [0, 0];
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha < SEEN) continue;
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = y;
    light += (pixels[i] * 0.21 + pixels[i + 1] * 0.72 + pixels[i + 2] * 0.07) * alpha;
    weight += alpha;
  }
  if (right < 0 || light / weight < DARK) return null;
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
