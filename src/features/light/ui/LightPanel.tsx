import { useMemo } from 'react';
import {
  AlertTriangle,
  Check,
  Crosshair,
  Eye,
  FlaskConical,
  Target,
  Telescope,
  Zap,
  X,
} from 'lucide-react';
import type { Voyage } from '../../../shared/document';
import {
  analyzeScenario,
  formatContactWindow,
  observationKey,
  type LightObservation,
} from '../../../shared/light';
import { length, sub } from '../../../shared/geometry';
import { formatTime } from '../../../shared/time';
import { evaluateLightCheck } from '../model/lightCheck';
import type { LightViewMode } from '../lib/camera';

interface Props {
  voyage: Voyage | null;
  time: number;
  view: LightViewMode;
  focus: string | null;
  locked: boolean;
  onViewChange: (view: LightViewMode) => void;
  onFocusChange: (key: string | null) => void;
  onSeek: (time: number | null) => void;
  onLoadCheck: () => void;
}

const VIEWS: readonly { id: LightViewMode; label: string; icon: typeof Eye }[] = [
  { id: 'overview', label: '航图总览', icon: Crosshair },
  { id: 'near', label: '近端舷窗', icon: Eye },
  { id: 'far', label: '远端母港', icon: Telescope },
];

function photonPhase(observation: LightObservation, time: number): string {
  const { emissionTime: te, receiveTime: tr, travelTime: tau } = observation.path;
  if (time < te - 1e-6) return '尚未发光';
  if (time >= tr - 1e-6) return '光已抵达';
  return `光子在途 ${Math.round(((time - te) / tau) * 100)}%`;
}

function LightRow({ observation, time, active, onSelect, onSeek }: {
  observation: LightObservation;
  time: number;
  active: boolean;
  onSelect: () => void;
  onSeek: (time: number) => void;
}) {
  const { flash, observer, path, occlusion } = observation;
  const statusClass = occlusion.blocked ? 'blocked' : occlusion.grazing ? 'graze' : 'clear';
  const statusText = occlusion.blocked ? '首闪被挡' : occlusion.grazing ? '擦边可见' : '清晰可见';
  const phase = photonPhase(observation, time);

  return <div
    className={`light-row ${statusClass}${active ? ' active' : ''}`}
    onClick={onSelect}
    role="button"
    tabIndex={0}
    aria-pressed={active}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect();
      }
    }}
  >
    <div className="light-row-top">
      <span className="observer-name" style={{ color: observer.color }}>
        <i style={{ background: observer.color }} />{observer.name}
        <small>{observer.detail}</small>
      </span>
      <span className={`status-badge ${statusClass}`}>{statusText}</span>
    </div>
    <div className="tick-pair">
      <button type="button" className="tick-chip emission" title={`跳到发光刻度 ${formatTime(path.emissionTime)}`}
        onClick={event => { event.stopPropagation(); onSeek(path.emissionTime); }}>
        <span className="tick-kind"><Zap size={11} />发光刻度</span>
        <strong>{formatTime(path.emissionTime)}</strong>
      </button>
      <span className="tick-link" aria-hidden="true">→</span>
      <button type="button" className="tick-chip receive" title={`跳到接收刻度 ${formatTime(path.receiveTime)}`}
        style={{ borderColor: `${observer.color}88` }}
        onClick={event => { event.stopPropagation(); onSeek(path.receiveTime); }}>
        <span className="tick-kind" style={{ color: observer.color }}><Telescope size={11} />接收刻度</span>
        <strong style={{ color: observer.color }}>{formatTime(path.receiveTime)}</strong>
      </button>
      <span className="travel-delay" title="有限光速传播时延">Δt {path.travelTime.toFixed(1)}</span>
    </div>
    <div className="light-row-detail">
      <span className={`phase-tag ${phase === '光已抵达' ? 'arrived' : ''}`}>{phase}</span>
      {occlusion.blocked ? (
        <span>
          沿光离开飞船→穿过中途→抵达眼睛的全程扫查「{observation.occluder?.name}」：
          {occlusion.contacts.map(window => formatContactWindow(window)).join('、')}
          {' '}进入盘体，最深间隙 {occlusion.minClearance.toFixed(1)}u。
          <button type="button" className="inline-seek" onClick={event => {
            event.stopPropagation(); onSeek(occlusion.closestTime);
          }}>查看遮挡最深时刻 {formatTime(occlusion.closestTime)}</button>
        </span>
      ) : occlusion.grazing ? (
        <span>
          {formatTime(occlusion.closestTime)} 光子最接近「{observation.occluder?.name}」边缘，
          最近间隙仅 +{occlusion.minClearance.toFixed(1)}u，光线刚绕开遮挡。
          <button type="button" className="inline-seek" onClick={event => {
            event.stopPropagation(); onSeek(occlusion.closestTime);
          }}>定位擦边时刻</button>
        </span>
      ) : (
        <span>
          光程 {length(sub(path.source, path.receiver)).toFixed(0)}u，全程无遮挡，
          扫查最近间隙 +{Number.isFinite(occlusion.minClearance) ? occlusion.minClearance.toFixed(1) : '∞'}u。
        </span>
      )}
    </div>
  </div>;
}

export function LightPanel({ voyage, time, view, focus, locked, onViewChange, onFocusChange, onSeek, onLoadCheck }: Props) {
  const analysis = useMemo(() => (voyage?.light ? analyzeScenario(voyage.light) : null), [voyage]);
  const verdict = useMemo(() => (analysis ? evaluateLightCheck(analysis) : null), [analysis]);
  const scenario = voyage?.light ?? null;
  const activeKey = focus ?? scenario?.grazeKey ?? null;

  return <section className="panel light-panel" aria-label="光讯观测">
    <div className="panel-head">
      <h2><Telescope size={16} /> 光讯观测 · 有限光速</h2>
      <button className="light-load-btn" title="重新载入光讯校验航次 FL-046" aria-label="载入光讯校验航次"
        disabled={locked} onClick={onLoadCheck}><FlaskConical size={15} /><span>校验航次</span></button>
    </div>
    <div className="panel-body">
      {!scenario || !analysis || !verdict ? <>
        <p className="empty">
          回放加入视点与有限传播速度后，可在同一读数中对照每道闪光的<strong>发光刻度</strong>与
          <strong>接收刻度</strong>，并按运动遮挡体的经过时段判定两侧可见性。
        </p>
        <button type="button" className="primary load-check" disabled={locked} onClick={onLoadCheck}>
          <FlaskConical size={16} /> 载入验证航次 FL-046
        </button>
        <p className="light-hint">验证场景：近端舷窗看清两次闪光；远端母港首闪被漂移遮挡体挡下，第二闪擦边绕出。</p>
      </> : <>
        <div className="view-segments" role="tablist" aria-label="观测视点">
          {VIEWS.map(item => {
            const Icon = item.icon;
            return <button key={item.id} type="button" role="tab" aria-selected={view === item.id}
              className={view === item.id ? 'active' : ''} onClick={() => onViewChange(item.id)}>
              <Icon size={14} />{item.label}
            </button>;
          })}
        </div>

        <div className={`check-verdict ${verdict.allPassed ? 'pass' : 'fail'}`}>
          <div className="verdict-head">
            {verdict.allPassed ? <Check size={15} /> : <AlertTriangle size={15} />}
            <strong>{verdict.allPassed ? '指定航次校验通过' : '校验结果与预期不符'}</strong>
            <span className="meta">FL-{String(voyage?.id ?? 0).padStart(3, '0')}</span>
          </div>
          <ul className="check-items">
            {verdict.items.map(item => <li key={item.id} className={item.ok ? 'ok' : 'bad'}>
              <span className="check-icon">{item.ok ? <Check size={11} /> : <X size={11} />}</span>
              <div>
                <div className="check-label">{item.label}</div>
                <div className="check-detail">{item.detail}</div>
              </div>
            </li>)}
          </ul>
          <button type="button" className="graze-seek" onClick={() => {
            onFocusChange(verdict.grazeObservation.key);
            onViewChange('overview');
            onSeek(verdict.grazeObservation.occlusion.closestTime);
          }}>
            <Target size={14} /> 定位擦边时刻 · 光线刚绕开遮挡边缘 {formatTime(verdict.grazeObservation.occlusion.closestTime)}
          </button>
        </div>

        <div className="light-readout">
          <div className="readout-caption">
            <span><Zap size={12} /> 同一读数：发光刻度 → 接收刻度</span>
            <span className="meta">c = {scenario.c} u/t</span>
          </div>
          {scenario.flashes.map(flash => <div className="flash-group" key={flash.id}>
            <div className="flash-group-title">
              <Zap size={13} />{flash.label}
              <span className="flash-time">{formatTime(flash.time)} 发光</span>
            </div>
            {scenario.observers.map(observer => {
              const observation = analysis.byKey[observationKey(flash.id, observer.id)];
              if (!observation) return null;
              return <LightRow key={observation.key} observation={observation} time={time}
                active={activeKey === observation.key}
                onSelect={() => onFocusChange(observation.key)}
                onSeek={onSeek} />;
            })}
          </div>)}
        </div>

        <p className="light-method">
          接收时刻按发光时的较早船位 S(T_e) 与运动观察者 O(T_r) 解有限光速方程；
          遮挡检查沿 [T_e, T_r] 逐时刻耦合光子 P(t) 与遮挡体 C(t) 扫查。
          点击任一行可在星图中聚焦该光路，拖动回放滑块可观看光子沿程移动。
        </p>
      </>}
    </div>
  </section>;
}
