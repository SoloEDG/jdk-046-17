import { Crosshair } from 'lucide-react';
import { formatTime } from '../../../shared/time';
import { OrbitCanvas } from './OrbitCanvas';
import { PORTS } from '../model/ports';

type Props = Parameters<typeof OrbitCanvas>[0] & { mode: string };

export function OrbitPanel({ mode, ...scene }: Props) {
  return <section className="orbit panel" aria-label="星球轨道">
    <div className="panel-head"><h2><Crosshair size={17} /> 星系航图</h2><span className="mode">{mode}</span></div>
    <div className="map">
      <OrbitCanvas {...scene} />
      <div className="map-time"><span>星系时钟</span><strong>{formatTime(scene.time)}</strong></div>
    </div>
    <div className="legend">
      {PORTS.map(item => <span key={item.id}><i style={{ background: item.color }} />{item.name}</span>)}
      <span className="legend-trail"><i />{scene.forecast ? '计划航迹' : '实际航迹'}</span>
    </div>
  </section>;
}
