import { round } from '../../../shared/geometry';
import { HOLD_LIMIT } from '../model/catalog';

export function CargoMeter({ mass }: { mass: number }) {
  return <div className="meter-group">
    <div className="metric-caption"><span>货舱载荷</span><strong>{round(mass)} / {HOLD_LIMIT} t</strong></div>
    <meter min={0} max={HOLD_LIMIT} value={mass} aria-label="货舱载荷" />
  </div>;
}
