/**
 * Prepara los fondos del Illimani: node scripts/fondos.mjs <carpeta con las imágenes>
 *
 * Cada imagen sale de la misma foto con otra luz. El script las lleva a un marco común,
 * sigue el borde de la montaña y guarda dos capas: el cielo, sin montaña, y la montaña
 * recortada. Así el reloj puede pasar por detrás de la cumbre.
 */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const WIDTH = 2336;
/** Alto de la foto original a ese ancho, y el cielo que se agrega encima. */
const PHOTO = 1551;
const EXTRA_SKY = 180;
const HEIGHT = PHOTO + EXTRA_SKY;
/** Recorte para celular, centrado en el Illimani. */
const SMALL = { left: 520, top: 0, width: 1400, height: HEIGHT };
/** Diferencia media, en píxeles, entre el borde de la imagen y el de la foto. */
const MAX_DRIFT = 4;

/** Escala y corrimiento de cada imagen respecto de la foto original. */
const FIT = {
  amanecer: [1, 0.8815, -0.000125, 0.118],
  dia: [1.000125, 0.89, -0.0003125, 0.107625],
  tarde: [0.99375, 0.89875, 0.001, 0.072625],
  atardecer: [1.003875, 1.000875, -0.0015625, 0.0171875],
  noche: [1.000125, 0.883625, -0.0000625, 0.1154375],
  nublado: [1, 0.882625, -0.000125, 0.0271875],
  lluvia: [1.000125, 0.892875, -0.0000625, 0.0015625],
  "lluvia-noche": [1, 0.913125, 0, 0.0863125],
};

const points = (text, place) => text.split(" ").map((pair) => place(...pair.split(",").map(Number)));
/** Borde de la montaña, trazado a mano sobre ampliaciones: cerros, Illimani y nevados lejanos. */
const RIDGE = [
  ...points(
    "0,221 95,221 130,236 185,263 245,252 300,256 350,278 385,292 405,287 440,308 480,328 518,346 545,354 565,347 590,360 612,358 640,333 690,310 760,294 875,281 915,285 960,287 1000,270 1045,263 1075,269 1200,265 1235,260 1300,260 1318,265",
    (x, y) => [x / 1.75, 620 + y / 1.75],
  ),
  ...points(
    "120,275 200,240 280,220 340,185 400,140 440,118 480,80 505,70 540,88 595,118 650,88 700,100 765,98 810,78 860,95 930,110 970,135 1010,182 1070,182 1110,205 1140,200 1170,235 1225,310 1270,325 1310,362",
    (x, y) => [(0.3 + (x / 1400) * 0.42) * WIDTH, EXTRA_SKY + (0.24 + (y / 400) * 0.18) * PHOTO],
  ),
  ...points(
    "145,187 200,213 225,211 260,232 285,228 340,251 400,252 450,251 510,241 560,250 600,258 625,252 648,235 690,260 720,254 745,244 790,246 840,234 870,244 905,264 940,248 965,256 1010,266 1060,264 1150,280 1250,292 1399,300",
    (x, y) => [1536 + x / 1.75, 700 + y / 1.75],
  ),
];

function traced() {
  const line = new Float32Array(WIDTH);
  for (let x = 0, k = 0; x < WIDTH; x++) {
    while (k < RIDGE.length - 2 && RIDGE[k + 1][0] < x) k++;
    const [[x0, y0], [x1, y1]] = [RIDGE[k], RIDGE[k + 1]];
    line[x] = y0 + (y1 - y0) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  }
  return line;
}

/** Lleva la imagen al marco común. Donde le falta cielo arriba, lo refleja y lo difumina. */
async function align(file, [scaleX, scaleY, moveX, moveY]) {
  const { data, info: { width, height } } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let y = 0; y < HEIGHT; y++) {
    const fromY = Math.min(height - 1.01, Math.abs((scaleY * ((y - EXTRA_SKY + 0.5) / PHOTO) + moveY) * height - 0.5));
    const y0 = Math.floor(fromY), dy = fromY - y0;
    for (let x = 0; x < WIDTH; x++) {
      const fromX = Math.min(width - 1.01, Math.max(0, (scaleX * ((x + 0.5) / WIDTH) + moveX) * width - 0.5));
      const x0 = Math.floor(fromX), dx = fromX - x0;
      for (let c = 0; c < 3; c++) {
        const i = (y0 * width + x0) * 3 + c, below = i + width * 3;
        out[(y * WIDTH + x) * 3 + c] =
          (data[i] * (1 - dx) + data[i + 3] * dx) * (1 - dy) + (data[below] * (1 - dx) + data[below + 3] * dx) * dy;
      }
    }
  }
  const missing = Math.ceil(EXTRA_SKY - (moveY / scaleY) * PHOTO);
  if (missing > 4) {
    const rows = missing + 60;
    const soft = await sharp(out, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
      .extract({ left: 0, top: 0, width: WIDTH, height: rows }).blur(28).raw().toBuffer();
    for (let i = 0; i < soft.length; i++) {
      const t = Math.min(1, (rows - Math.floor(i / (WIDTH * 3))) / 90);
      out[i] += (soft[i] - out[i]) * t;
    }
  }
  return out;
}

/** El camino de mayor contraste cerca del trazo, columna por columna, sin saltos. */
function findRidge(image, guess) {
  const REACH = 24, OPTIONS = REACH * 2 + 1, MAX_STEP = 4;
  const at = (x, y, c) => image[(y * WIDTH + x) * 3 + c];
  const start = guess.map(Math.round);
  const from = new Int8Array(WIDTH * OPTIONS);
  let before = new Float64Array(OPTIONS), now = new Float64Array(OPTIONS);
  for (let x = 0; x < WIDTH; x++) {
    const slope = x ? start[x] - start[x - 1] : 0;
    // Sobre el Illimani el trazo es menos exacto que en los costados.
    const trust = x > 753 && x < 1619 ? 10 : 6;
    for (let k = 0; k < OPTIONS; k++) {
      const y = start[x] - REACH + k;
      let contrast = 0;
      for (let c = 0; c < 3; c++)
        contrast += Math.abs(at(x, y - 1, c) + at(x, y - 2, c) + at(x, y - 3, c) - at(x, y, c) - at(x, y + 1, c) - at(x, y + 2, c)) / 3;
      let best = x ? -Infinity : 0, step = 0;
      for (let move = -MAX_STEP; x && move <= MAX_STEP; move++) {
        const previous = k + slope + move;
        if (previous < 0 || previous >= OPTIONS) continue;
        const score = before[previous] - Math.abs(move) * 6;
        if (score > best) [best, step] = [score, slope + move];
      }
      now[k] = Math.min(contrast, 110) - 35 * ((k - REACH) / trust) ** 2 + best;
      from[x * OPTIONS + k] = step;
    }
    [before, now] = [now, before];
  }
  const ridge = new Float32Array(WIDTH);
  for (let x = WIDTH - 1, k = before.indexOf(Math.max(...before)); x >= 0; x--) {
    ridge[x] = start[x] - REACH + k;
    k = Math.min(OPTIONS - 1, Math.max(0, k + from[x * OPTIONS + k]));
  }
  // Promedio de cinco columnas, sin mezclar escalones de verdad.
  return ridge.map((y, x) => {
    let sum = 0, weight = 0;
    for (let j = -2; j <= 2; j++)
      if (Math.abs(ridge[x + j] - y) < 6) [sum, weight] = [sum + ridge[x + j] * (3 - Math.abs(j)), weight + 3 - Math.abs(j)];
    return sum / weight;
  });
}

/** Separa el cielo, rellenado donde estaba la montaña, y la montaña con borde suave. */
function split(image, ridge) {
  const at = (x, y, c) => image[(y * WIDTH + x) * 3 + c];
  // Suma acumulada del cielo justo encima del borde, para promediar rápido.
  const total = new Float64Array((WIDTH + 1) * 3);
  for (let x = 0; x < WIDTH; x++) {
    const y = Math.round(ridge[x]) - 12;
    for (let c = 0; c < 3; c++) total[(x + 1) * 3 + c] = total[x * 3 + c] + (at(x, y, c) + at(x, y - 1, c) + at(x, y - 2, c)) / 3;
  }
  const sky = Buffer.from(image), front = Buffer.alloc(WIDTH * HEIGHT * 4);
  for (let x = 0; x < WIDTH; x++) {
    const edge = ridge[x], top = Math.floor(edge) - 10;
    for (let y = top; y < HEIGHT; y++) {
      // Más abajo se promedia más ancho: el relleno queda cada vez más liso.
      const spread = Math.round(3 + Math.max(0, y - edge) * 0.9);
      const left = Math.max(0, x - spread), right = Math.min(WIDTH, x + spread + 1);
      const t = Math.min(1, (y - top + 1) / 6);
      for (let c = 0; c < 3; c++) {
        const i = (y * WIDTH + x) * 3 + c;
        sky[i] = image[i] + ((total[right * 3 + c] - total[left * 3 + c]) / (right - left) - image[i]) * t;
      }
    }
    for (let y = Math.floor(edge) - 2; y < HEIGHT; y++) {
      const t = Math.min(1, Math.max(0, (y + 1.4 - edge) / 2.4));
      // El color del borde se toma un poco más adentro, para no arrastrar cielo.
      const inside = Math.max(y, Math.min(HEIGHT - 1, Math.ceil(edge) + 1));
      const i = (y * WIDTH + x) * 4;
      for (let c = 0; c < 3; c++) front[i + c] = at(x, inside, c);
      front[i + 3] = Math.round(t * t * (3 - 2 * t) * 255);
    }
  }
  return {
    sky: () => sharp(sky, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } }),
    front: () => sharp(front, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }),
  };
}

const source = process.argv[2];
if (!source) {
  console.error("Falta la carpeta con las imágenes.\nUso: node scripts/fondos.mjs <carpeta>");
  process.exit(1);
}
const target = join(import.meta.dirname, "../public/fondos");
await mkdir(target, { recursive: true });
const guess = traced();

await Promise.all(Object.entries(FIT).map(async ([name, fit]) => {
  const image = await align(join(source, `${name}.jpg`), fit);
  const ridge = findRidge(image, guess);
  const drift = ridge.reduce((sum, y, x) => sum + Math.abs(y - guess[x]), 0) / WIDTH;
  if (drift > MAX_DRIFT) {
    console.error(`${name}: la montaña no coincide con la foto original (${drift.toFixed(1)} px). No se guardó.`);
    process.exitCode = 1;
    return;
  }
  const { sky, front } = split(image, ridge);
  const save = { alphaQuality: 90, effort: 5 };
  const files = await Promise.all([
    sky().resize(1920).webp({ quality: 80 }).toFile(join(target, `${name}-cielo.webp`)),
    front().resize(1920).webp({ quality: 66, ...save }).toFile(join(target, `${name}-montana.webp`)),
    sky().extract(SMALL).resize(1200).webp({ quality: 78 }).toFile(join(target, `${name}-cielo-1200.webp`)),
    front().extract(SMALL).resize(1200).webp({ quality: 60, ...save }).toFile(join(target, `${name}-montana-1200.webp`)),
  ]);
  const weight = (a, b) => `${Math.round((files[a].size + files[b].size) / 1024)} KB`;
  console.log(`${name}: ${weight(0, 1)}, celular ${weight(2, 3)}, diferencia ${drift.toFixed(1)} px`);
}));
