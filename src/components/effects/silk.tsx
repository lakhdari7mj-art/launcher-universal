import { useContext, useEffect, useRef } from "react";

import { Running } from "@/lib/motion";
import { animate } from "@/lib/ticker";

/** Au-delà, le dessin est agrandi : ses formes sont si douces que rien ne se perd. */
const MAX_PIXELS = 3_700_000;
/** Le passage d'une couleur d'onglet à l'autre. */
const BLEND_MS = 700;

const VERTEX = "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }";

/**
 * Deux voiles tendus en travers de l'écran : un bord net et lumineux, puis une longue chute vers la nuit.
 * Le grain final, d'une demi-nuance, efface les bandes que font d'habitude les dégradés sombres.
 */
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float time;
uniform vec3 night;
uniform vec3 tint;
uniform vec3 reflection;

// Le corps du voile reste bleu : en grand, une teinte chaude sur de la nuit devient grise.
const vec3 BLUE = vec3(0.17, 0.40, 0.80);

// x : le corps, y : le liseré.
vec2 veil(vec2 p, float height, float slope, float sway, float speed, float seed) {
  float line = height + slope * p.x
    + sway * sin(p.x * 1.35 + time * speed + seed)
    + sway * 0.45 * sin(p.x * 2.7 - time * speed * 0.7 + seed * 2.3);
  float below = line - p.y;
  float fold = 0.72 + 0.28 * sin(p.x * 1.9 + time * speed * 0.6 + seed * 1.7);
  float edge = smoothstep(-0.012, 0.05, below) * fold;
  return edge * vec2(exp(-max(below, 0.0) * 3.4), exp(-max(below, 0.0) * 13.0));
}

float grain(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec2 uv = gl_FragCoord.xy / size;
  // Mesuré en hauteurs d'écran : les voiles gardent leur forme sur un écran très large.
  vec2 p = vec2((uv.x - 0.5) * size.x / size.y, uv.y);
  vec3 color = night * (0.82 + 0.4 * uv.y);
  vec2 first = veil(p, 0.93, 0.10, 0.075, 0.11, 0.4);
  vec2 second = veil(p, 0.60, -0.13, 0.09, 0.08, 2.6);
  vec3 body = mix(BLUE, tint, 0.3);
  color += body * first.x * 0.14 + tint * first.y * 0.07;
  color += body * second.x * 0.07 + mix(tint, reflection, 0.5) * second.y * 0.06;
  color += (grain(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(color, 1.0);
}`;

type Rgb = [number, number, number];

/** N'importe quelle couleur CSS, de 0 à 1. */
function rgb(color: string): Rgb {
  const context = document.createElement("canvas").getContext("2d")!;
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

function prepare(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, "p");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  // Un seul triangle, plus grand que l'écran.
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const places = { size: at("size"), time: at("time"), night: at("night"), tint: at("tint"), reflection: at("reflection") };
  return { gl, places };
}

/** Le fond de l'app. À l'arrêt, la dernière image reste affichée et plus rien n'est calculé. */
export function Silk({ tint, reflection }: { tint: string; reflection: string }) {
  const running = useContext(Running);
  const canvas = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  const shown = useRef<Rgb[] | null>(null);
  /** Gardé d'un onglet à l'autre : le préparer prend un moment. */
  const ready = useRef<ReturnType<typeof prepare>>(null);

  useEffect(() => {
    const element = canvas.current!;
    const night = rgb(getComputedStyle(document.documentElement).getPropertyValue("--background"));
    const wanted = [rgb(tint), rgb(reflection)];
    const from = shown.current ?? wanted;
    let passed = running ? 0 : BLEND_MS;
    ready.current ??= prepare(element);
    const draw = (elapsed = 0) => {
      if (!ready.current) return;
      const { gl, places } = ready.current;
      time.current += elapsed / 1000;
      passed = Math.min(BLEND_MS, passed + elapsed);
      const way = 1 - (1 - passed / BLEND_MS) ** 3;
      const colors = wanted.map((to, i) => to.map((v, n) => from[i][n] + (v - from[i][n]) * way) as Rgb);
      shown.current = colors;
      gl.viewport(0, 0, element.width, element.height);
      gl.uniform2f(places.size, element.width, element.height);
      gl.uniform1f(places.time, time.current);
      gl.uniform3fv(places.night, night);
      gl.uniform3fv(places.tint, colors[0]);
      gl.uniform3fv(places.reflection, colors[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const observer = new ResizeObserver(() => {
      const [width, height] = [element.clientWidth * devicePixelRatio, element.clientHeight * devicePixelRatio];
      const scale = Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)));
      element.width = Math.max(1, Math.round(width * scale));
      element.height = Math.max(1, Math.round(height * scale));
      draw();
    });
    observer.observe(element);
    // La carte graphique peut reprendre sa mémoire : le fond uni reste, puis le dessin revient.
    const lost = (e: Event) => {
      e.preventDefault();
      ready.current = null;
    };
    const back = () => {
      ready.current = prepare(element);
      draw();
    };
    element.addEventListener("webglcontextlost", lost);
    element.addEventListener("webglcontextrestored", back);
    const stop = running ? animate(draw) : undefined;
    return () => {
      stop?.();
      observer.disconnect();
      element.removeEventListener("webglcontextlost", lost);
      element.removeEventListener("webglcontextrestored", back);
    };
  }, [tint, reflection, running]);

  return <canvas ref={canvas} className="absolute inset-0 size-full" />;
}
