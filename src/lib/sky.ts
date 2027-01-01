export type RGB = [number, number, number];

/** Hora, color de arriba y color del horizonte. Entre dos filas se mezcla. */
const STOPS: [hour: number, top: RGB, bottom: RGB][] = [
  [5, [14, 22, 66], [66, 62, 130]],
  [6.5, [52, 72, 158], [250, 150, 130]],
  [8.5, [28, 98, 196], [120, 186, 232]],
  [13, [16, 92, 200], [92, 176, 234]],
  [17, [44, 84, 180], [240, 176, 130]],
  [18.6, [52, 42, 122], [244, 112, 110]],
  [20, [14, 20, 62], [52, 50, 116]],
  [21, [9, 14, 48], [30, 36, 92]],
];

const NIGHT: RGB = [16, 26, 74];
/** Opacidad del velo azul noche que se dibuja detrás del texto. */
export const VEIL = 0.35;
/** En la franja el texto llega hasta abajo: el velo crece y la montaña se transparenta. */
export const STRIP_VEIL = 0.6;
export const STRIP_MOUNTAIN = 0.55;
/** Altura donde termina el degradado, como fracción de la pantalla. */
export const HORIZON = 0.85;

export const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export const css = (color: RGB, alpha = 1) =>
  `rgba(${color.map(Math.round).join(", ")}, ${alpha})`;

export const veilColor = (alpha: number) => css(NIGHT, alpha);

export function skyColors(hour: number): { top: RGB; bottom: RGB } {
  const last = STOPS[STOPS.length - 1];
  if (hour < STOPS[0][0] || hour >= last[0]) return { top: last[1], bottom: last[2] };
  const next = STOPS.findIndex((stop) => stop[0] > hour);
  const [from, to] = [STOPS[next - 1], STOPS[next]];
  const t = (hour - from[0]) / (to[0] - from[0]);
  return { top: mix(from[1], to[1], t), bottom: mix(from[2], to[2], t) };
}

/** Color detrás del texto más bajo de la pantalla (45 % de la altura), con el velo puesto. */
export function textBackdrop(hour: number): RGB {
  const { top, bottom } = skyColors(hour);
  return mix(mix(top, bottom, 0.45 / HORIZON), NIGHT, VEIL);
}

/** Peor caso de la franja: nieve blanca sobre el horizonte, con su velo. */
export function stripBackdrop(hour: number): RGB {
  const snow = mix(skyColors(hour).bottom, [255, 255, 255], 0.85);
  return mix(mix(skyColors(hour).bottom, snow, STRIP_MOUNTAIN), NIGHT, STRIP_VEIL);
}

/** Contraste WCAG entre el color y el blanco, de 1 a 21. */
export function contrastWithWhite(color: RGB): number {
  const [r, g, b] = color.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
