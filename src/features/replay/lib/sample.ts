import type { FlightFrame, Voyage } from '../../../shared/document';
import { blend, mix } from '../../../shared/geometry';

export function sampleVoyage(voyage: Voyage, time: number): FlightFrame {
  const { frames } = voyage;
  const index = frames.findIndex(frame => frame.time >= time);
  if (index === -1) return frames.at(-1)!;
  const after = frames[index];
  if (index === 0 || after.time === time) return after;
  const before = frames[index - 1];
  const fraction = (time - before.time) / (after.time - before.time);
  return {
    time,
    position: blend(before.position, after.position, fraction),
    velocity: blend(before.velocity, after.velocity, fraction),
    fuel: mix(before.fuel, after.fuel, fraction),
    mass: mix(before.mass, after.mass, fraction),
  };
}
