// Misure del mondo, in pixel logici (la tela è 480x360, poi scalata x2 a 960x720).
export const W = 480;
export const H = 360;
export const STAGE_W = 1000; // larghezza della piazza
export const FLOOR = 216; // y a schermo della profondità z = 0 (il fondo)
export const ZMAX = 116; // profondità massima (il bordo davanti)
export const GRAV = 0.36;
export const FPS = 60;

export const rnd = Math.random;
export const rint = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
export const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
