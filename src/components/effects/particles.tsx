import { useContext, useEffect, useRef } from "react";

import { Running } from "@/lib/motion";

/** Une particule pour cette surface, en pixels carrés. */
const AREA = 11_000;
const MAX = 170;
const FRAME_MS = 1000 / 30;

type Particle = { x: number; y: number; size: number; speed: number; sway: number; phase: number; alpha: number; color: number };

/** De petites et proches, peu de grandes et floues : le fond prend de la profondeur. */
function create(): Particle {
  const depth = Math.random();
  const large = Math.random() < 0.12;
  return {
    x: Math.random(),
    y: Math.random(),
    size: large ? 30 + Math.random() * 34 : 8 + depth * 13,
    speed: large ? 5 + Math.random() * 4 : 7 + depth * 15,
    sway: 8 + Math.random() * 22,
    phase: Math.random() * Math.PI * 2,
    alpha: large ? 0.22 : 0.55 + depth * 0.45,
    color: Math.floor(Math.random() * 3),
  };
}

/** Un point lumineux dessiné une fois, puis recopié : c'est bien plus léger que de flouter. */
function sprite(base: string) {
  // Éclaircie : une couleur sombre ferait une tache au lieu d'une lumière.
  const color = `color-mix(in srgb, ${base} 45%, white)`;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  for (const [fill, opacity] of [
    [color, 1],
    ["#fff", 0.75],
  ] as const) {
    const light = context.createRadialGradient(32, 32, 0, 32, 32, fill === color ? 32 : 13);
    light.addColorStop(0, fill);
    light.addColorStop(0.25, `color-mix(in srgb, ${fill} 55%, transparent)`);
    light.addColorStop(1, "transparent");
    context.globalAlpha = opacity;
    context.fillStyle = light;
    context.fillRect(0, 0, 64, 64);
  }
  return canvas;
}

/** Des particules qui montent lentement. À l'arrêt, l'image reste affichée et plus rien n'est calculé. */
export function Particles({ colors }: { colors: string[] }) {
  const running = useContext(Running);
  const canvas = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const time = useRef(0);

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d")!;
    const sprites = colors.map(sprite);
    const draw = () => {
      const { width, height } = element;
      context.clearRect(0, 0, width, height);
      for (const p of particles.current) {
        const seconds = time.current / 1000;
        const margin = p.size * 2;
        const way = height + margin * 2;
        const y = ((((p.y * way - seconds * p.speed) % way) + way) % way) - margin;
        const x = p.x * width + Math.sin(seconds * 0.35 + p.phase) * p.sway;
        context.globalAlpha = p.alpha * (0.72 + 0.28 * Math.sin(seconds * 0.9 + p.phase * 3));
        context.drawImage(sprites[p.color % sprites.length], x - p.size / 2, y - p.size / 2, p.size, p.size);
      }
    };
    const resize = () => {
      element.width = element.clientWidth;
      element.height = element.clientHeight;
      const count = Math.min(MAX, Math.round((element.width * element.height) / AREA));
      while (particles.current.length < count) particles.current.push(create());
      particles.current.length = count;
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    let request = 0;
    let last = 0;
    const step = (now: number) => {
      request = requestAnimationFrame(step);
      if (now - last < FRAME_MS - 2) return;
      time.current += last ? Math.min(100, now - last) : 0;
      last = now;
      draw();
    };
    if (running) request = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
    };
  }, [colors, running]);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />;
}
