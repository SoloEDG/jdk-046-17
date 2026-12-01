import { cargo, HOLD_LIMIT, HULL_MASS } from '../model/catalog';

export const loadMass = (ids: readonly string[]) => ids.reduce((mass, id) => mass + cargo(id).mass, 0);
export const shipMass = (ids: readonly string[]) => HULL_MASS + loadMass(ids);

export function toggleCargo(ids: readonly string[], id: string): readonly string[] {
  if (ids.includes(id)) return ids.filter(value => value !== id);
  if (loadMass(ids) + cargo(id).mass > HOLD_LIMIT) return ids;
  return [...ids, id];
}
