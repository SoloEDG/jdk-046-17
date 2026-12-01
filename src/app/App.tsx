import { useMemo, useState } from 'react';
import { Fuel, Orbit, RotateCcw } from 'lucide-react';
import { round } from '../shared/geometry';
import { analyzeScenario } from '../shared/light';
import { CargoPanel } from '../features/cargo';
import { FUEL_CAPACITY, PlanPanel } from '../features/maneuvers';
import { OrbitPanel, port, portState } from '../features/orbits';
import { OrdersPanel } from '../features/orders';
import { ReplayPanel, sampleVoyage, startTime, endTime } from '../features/replay';
import { LightPanel } from '../features/light';
import type { LightCanvasState, LightViewMode } from '../features/light';
import { useFreight } from './useFreight';

export function App() {
  const game = useFreight();
  const { session, flight, cursor, forecast, mass } = game;
  const reviewing = cursor !== null && session.archive;
  const voyage = flight || (reviewing ? session.archive : null);
  const time = flight ? game.clock : (cursor ?? session.time);
  const frame = voyage ? sampleVoyage(voyage, time) : {
    time, ...portState(session.ship.port, time), fuel: session.ship.fuel, mass,
  };
  const trail = voyage ? [...voyage.frames.filter(point => point.time < time), frame] : (forecast?.frames ?? []);
  const state = flight ? '航行中' : reviewing ? '航程回放' : '停泊中';

  const [lightView, setLightView] = useState<LightViewMode>('overview');
  const [lightFocus, setLightFocus] = useState<string | null>(null);
  const lightAnalysis = useMemo(
    () => (voyage?.light ? analyzeScenario(voyage.light) : null),
    [voyage],
  );
  const lightState: LightCanvasState | undefined = voyage?.light && lightAnalysis
    ? {
      scenario: voyage.light,
      analysis: lightAnalysis,
      view: lightView,
      focus: lightFocus,
      spanStart: startTime(voyage),
      spanEnd: endTime(voyage),
    }
    : undefined;

  return <main className="workspace">
    <header className="top">
      <div className="brand"><Orbit size={30} /><div><span>ORBITAL FREIGHT</span><h1>远星邮航</h1></div></div>
      <div className="telemetry">
        <div><span>飞船状态</span><strong>{state === '停泊中' ? port(session.ship.port).name : state}</strong></div>
        <div><span>储备燃料</span><strong>{round(frame.fuel)} u</strong></div>
        <div><span>运费收入</span><strong>{session.credits} CR</strong></div>
        <button title="站内补给，耗时 6" disabled={Boolean(flight) || session.ship.fuel >= FUEL_CAPACITY} onClick={game.fuel}><Fuel size={16} /> 补给</button>
        <button aria-label="重开游戏" title="重开游戏" disabled={Boolean(flight)} onClick={game.reset}><RotateCcw size={16} /></button>
      </div>
    </header>
    <div className="grid">
      <div className="column">
        <OrbitPanel mode={state} time={time} target={voyage?.order.target ?? session.order?.target ?? null}
          ship={frame} trail={trail} forecast={!voyage} light={lightState} />
        <PlanPanel order={session.order} plan={session.plan} forecast={forecast} locked={Boolean(flight)}
          onPlan={game.plan} onSuggest={game.suggest} onLaunch={game.launch} />
      </div>
      <aside className="column">
        <OrdersPanel active={session.order} port={session.ship.port} locked={Boolean(flight)}
          last={session.archive?.result} onAccept={game.accept} onCancel={game.cancel} />
        <CargoPanel ids={session.cargoIds} order={session.order} locked={Boolean(flight)} onToggle={game.cargo} />
        <ReplayPanel voyage={session.archive} cursor={cursor} playing={game.playing} locked={Boolean(flight)}
          onSeek={game.seek} onPlay={game.play} />
        <LightPanel voyage={session.archive} time={time} view={lightView} focus={lightFocus}
          locked={Boolean(flight)} onViewChange={setLightView} onFocusChange={setLightFocus}
          onSeek={game.seek} onLoadCheck={game.loadLightCheck} />
      </aside>
    </div>
  </main>;
}
