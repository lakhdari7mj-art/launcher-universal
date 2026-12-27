/** Cadence commune des fonds animés. Une seule horloge : l'écran n'est recomposé que 30 fois par seconde, même à 120 Hz. */
const FRAME_MS = 1000 / 30;

type Draw = (elapsed: number) => void;

const draws = new Set<Draw>();
let timer = 0;
let request = 0;
let last = 0;

function wait() {
  timer = window.setTimeout(() => (request = requestAnimationFrame(tick)), Math.max(0, FRAME_MS - 4 - (performance.now() - last)));
}

function tick() {
  // Pas l'heure donnée par le navigateur : quand il est chargé, elle a du retard et la cadence doublerait.
  const now = performance.now();
  // Après une pause, on reprend où on en était au lieu de sauter.
  const elapsed = Math.min(100, now - last);
  last = now;
  for (const draw of draws) draw(elapsed);
  wait();
}

/** Appelle `draw` à chaque image, avec les millisecondes écoulées. Rend la fonction qui arrête. */
export function animate(draw: Draw): () => void {
  draws.add(draw);
  if (draws.size === 1) {
    last = performance.now();
    wait();
  }
  return () => {
    draws.delete(draw);
    if (draws.size > 0) return;
    window.clearTimeout(timer);
    cancelAnimationFrame(request);
  };
}
