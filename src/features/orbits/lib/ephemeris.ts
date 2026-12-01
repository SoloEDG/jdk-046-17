import type { PortId } from '../../../shared/document';
import { vec } from '../../../shared/geometry';
import { port } from '../model/ports';

export function portState(id: PortId, time: number) {
  const item = port(id);
  const angularSpeed = Math.PI * 2 / item.period;
  const angle = item.phase + time * angularSpeed;
  const x = Math.cos(angle) * item.radius;
  const y = Math.sin(angle) * item.radius;
  return { position: vec(x, y), velocity: vec(-angularSpeed * y, angularSpeed * x) };
}
