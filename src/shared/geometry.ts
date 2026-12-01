export type Vec = Readonly<{ x: number; y: number }>;

export const vec = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => vec(a.x + b.x, a.y + b.y);
export const sub = (a: Vec, b: Vec): Vec => vec(a.x - b.x, a.y - b.y);
export const scale = (a: Vec, k: number): Vec => vec(a.x * k, a.y * k);
export const length = (a: Vec) => Math.hypot(a.x, a.y);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const blend = (a: Vec, b: Vec, t: number): Vec => vec(mix(a.x, b.x, t), mix(a.y, b.y, t));
export const round = (n: number, places = 1) => n.toFixed(places);
