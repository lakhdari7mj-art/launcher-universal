/** Où est le sujet d'une image large, de 0 (à gauche) à 1 (à droite) : là où il y a le plus de contours, loin d'un fond uni. */
export function subject(pixels: ArrayLike<number>, width: number, height: number): number {
  const light = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11;
  };
  const columns = Array.from({ length: width }, (_, x) => {
    if (x === 0 || x === width - 1) return 0;
    let sum = 0;
    // Le bas passe sous le texte de la carte.
    for (let y = 1; y < height * 0.8; y++) sum += Math.abs(light(x + 1, y) - light(x - 1, y)) + Math.abs(light(x, y + 1) - light(x, y - 1));
    return sum;
  });
  // Un fond agité partout ne doit pas l'emporter : seul compte ce qui dépasse la moyenne.
  const mean = columns.reduce((a, b) => a + b, 0) / width;
  const strong = columns.map((c) => Math.max(0, c - mean * 0.8));
  const half = Math.round(width * 0.1);
  let best = { x: (width - 1) / 2, sum: 0 };
  for (let x = half; x < width - half; x++) {
    let sum = 0;
    for (let k = -half; k <= half; k++) sum += strong[x + k] * (1 - Math.abs(k) / (half + 1));
    // À égalité, le plus près du milieu.
    sum *= 1 - 0.15 * Math.abs((2 * x) / (width - 1) - 1);
    if (sum > best.sum) best = { x, sum };
  }
  return best.x / (width - 1);
}

export async function subjectOf(url: string): Promise<number> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 120;
  canvas.height = Math.max(8, Math.round((120 * image.naturalHeight) / image.naturalWidth));
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return subject(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
}

/** La position à donner à `object-position` pour que ce point de l'image tombe au milieu du cadre, sans découvrir un bord. */
export function framing(focus: number, image: number, frame: number): number {
  const spare = image / frame - 1;
  if (spare <= 0) return 50;
  return Math.min(100, Math.max(0, ((focus * (spare + 1) - 0.5) / spare) * 100));
}
