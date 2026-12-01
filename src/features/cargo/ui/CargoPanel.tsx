import { Box, Check, Plus } from 'lucide-react';
import type { ActiveOrder } from '../../../shared/document';
import { loadMass } from '../lib/manifest';
import { CARGO, HOLD_LIMIT } from '../model/catalog';
import { CargoMeter } from './CargoMeter';

interface Props {
  ids: readonly string[];
  order: ActiveOrder | null;
  locked: boolean;
  onToggle: (id: string) => void;
}

export function CargoPanel({ ids, order, locked, onToggle }: Props) {
  const mass = loadMass(ids);
  return <section className="panel">
    <div className="panel-head"><h2><Box size={16} /> 货舱</h2><span className="meta">HOLD</span></div>
    <div className="panel-body">
      <CargoMeter mass={mass} />
      <div className="inventory">
        {CARGO.map(item => {
          const loaded = ids.includes(item.id);
          const required = order?.cargoIds.includes(item.id);
          return <button key={item.id} type="button" className={'cargo-row ' + (loaded ? 'loaded' : '')}
            aria-pressed={loaded} disabled={locked || (!loaded && mass + item.mass > HOLD_LIMIT)}
            onClick={() => onToggle(item.id)}>
            <span className={'cargo-icon ' + item.color}><Box size={15} /></span>
            <span className="cargo-name">{item.name}{required && <small>任务货</small>}</span>
            <span className="numeric">{item.mass.toFixed(1)} t</span>
            {loaded ? <Check size={14} /> : <Plus size={14} />}
          </button>;
        })}
      </div>
    </div>
  </section>;
}
