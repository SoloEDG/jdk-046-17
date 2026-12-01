import type { Vec } from './geometry';
import { add, length, scale, sub } from './geometry';
import { clamp } from './time';

/**
 * 有限传播速度的光讯观测模型。
 *
 * 时间轴与回放共用同一个星系时钟 t：
 *   - 闪光在 t_e 由飞船在「发光时刻的较早船位」S = ship(t_e) 发出；
 *   - 观察者（舷窗 / 母港望远镜）自身也在运动，接收时刻 t_r 满足
 *         t_r - t_e = |S - O(t_r)| / c
 *     即接收位置取观察者在 t_r 的位置，而不是发光时刻的位置；
 *   - 光子沿 S -> O(t_r) 直线匀速传播，速度大小为 c；
 *   - 遮挡体同样按 t 运动，遮挡判定在整条经过时段 [t_e, t_r] 上
 *     逐时刻比较「光子位置 P(t)」与「遮挡体中心 C(t)」，
 *     而不是只在发光或接收的某一个时刻检查。
 */

export const LIGHT_SPEED = 20; // 世界坐标单位 / 星系时钟单位
/** 最近间隙小于该值（单位同世界坐标）时记为「擦边」而非畅通。 */
export const GRAZE_CLEARANCE_LIMIT = 2.5;
const EPS = 1e-6;

export interface LightObserver {
  id: string;
  /** 视角名称，如「近端舷窗」「远端母港」。 */
  name: string;
  /** 视角说明，如「随行观测艇」「曙光港望远镜」。 */
  detail: string;
  color: string;
  /** 观察者在星系时钟 t 的位置（母港随轨道运动，舷窗随观测艇运动）。 */
  positionAt: (time: number) => Vec;
}

export interface LightOccluder {
  id: string;
  name: string;
  /** 圆形遮挡体半径（世界坐标单位）。 */
  radius: number;
  color: string;
  /** 遮挡体在星系时钟 t 的中心位置（遮挡体也在运动）。 */
  positionAt: (time: number) => Vec;
}

export interface LightFlash {
  id: string;
  /** 发光刻度 t_e。 */
  time: number;
  label: string;
  /** 发光时刻的光源位置 —— 必须取自 t_e 当时的（较早）船位。 */
  sourceAt: (emissionTime: number) => Vec;
}

export interface LightScenario {
  /** 光速 c（世界单位 / 时钟单位）。 */
  c: number;
  observers: readonly LightObserver[];
  occluders: readonly LightOccluder[];
  flashes: readonly LightFlash[];
  /** 默认强调的观测键 `${flashId}::${observerId}`（通常是擦边航次）。 */
  grazeKey?: string;
}

export interface LightPath {
  emissionTime: number;
  /** 接收刻度 t_r（由有限光速方程解出）。 */
  receiveTime: number;
  /** 传播时延 t_r - t_e。 */
  travelTime: number;
  /** 发光时的较早船位 S。 */
  source: Vec;
  /** 接收时刻的观察者位置 O(t_r)。 */
  receiver: Vec;
  /** 光子速度向量，模长等于 c。 */
  photonVelocity: Vec;
}

export interface ContactWindow {
  /** 进入遮挡盘体的时刻。 */
  enter: number;
  /** 离开遮挡盘体的时刻。 */
  exit: number;
}

export interface OcclusionReport {
  /** 光路在 [t_e, t_r] 内是否与遮挡盘体内部相交。 */
  blocked: boolean;
  /** 未被挡但最近间隙很小，属于擦边通过。 */
  grazing: boolean;
  /** min over t∈[t_e,t_r] of |P(t)-C(t)| - radius（负值表示穿入盘体）。 */
  minClearance: number;
  /** 取得最近间隙的时刻（光子最接近遮挡边缘的经过时刻）。 */
  closestTime: number;
  /** 穿入/穿出盘体的时间窗（沿光的经过时段扫查得到）。 */
  contacts: ContactWindow[];
  /** 扫查采样数。 */
  sweepSamples: number;
}

export interface OccluderInspection {
  occluder: LightOccluder;
  report: OcclusionReport;
}

export interface LightObservation {
  key: string;
  flash: LightFlash;
  observer: LightObserver;
  path: LightPath;
  /** 最具决定性的遮挡体的扫查结论（按最小间隙排序）。 */
  occlusion: OcclusionReport;
  /** 给出该结论的遮挡体；无遮挡体时为 null。 */
  occluder: LightOccluder | null;
  /** 对每个遮挡体的完整扫查结果。 */
  inspections: readonly OccluderInspection[];
}

export interface LightAnalysis {
  observations: readonly LightObservation[];
  byKey: Readonly<Record<string, LightObservation>>;
}

export const observationKey = (flashId: string, observerId: string) => `${flashId}::${observerId}`;

/** 光子在星系时钟 t 的位置；t 落在 [t_e, t_r] 之外时钳到端点。 */
export function photonPosition(path: LightPath, time: number): Vec {
  const fraction = clamp((time - path.emissionTime) / path.travelTime, 0, 1);
  return {
    x: path.source.x + (path.receiver.x - path.source.x) * fraction,
    y: path.source.y + (path.receiver.y - path.source.y) * fraction,
  };
}

/**
 * 求解有限光速下的接收时刻。
 * 方程：h(t_r) = (t_r - t_e) - |S - O(t_r)| / c = 0。
 * 观察者速度远小于 c 时 h 单调，二分法稳定收敛；
 * 注意 S 固定为发光时刻的较早船位，O 取接收时刻的运动位置。
 */
export function solveLightPath(flash: LightFlash, observer: LightObserver, c: number): LightPath {
  const emissionTime = flash.time;
  const source = flash.sourceAt(emissionTime);
  const distanceToObserver = (receiveTime: number) =>
    length(sub(source, observer.positionAt(receiveTime)));

  let low = emissionTime;
  let high = emissionTime + distanceToObserver(emissionTime) / c + 1;
  for (let guard = 0; guard < 240 && high - emissionTime < distanceToObserver(high) / c; guard += 1) {
    high *= 1.6;
  }
  for (let iteration = 0; iteration < 96; iteration += 1) {
    const middle = (low + high) / 2;
    const residual = (middle - emissionTime) - distanceToObserver(middle) / c;
    if (residual < 0) low = middle;
    else high = middle;
  }
  const receiveTime = (low + high) / 2;
  const receiver = observer.positionAt(receiveTime);
  const travelTime = receiveTime - emissionTime;
  return {
    emissionTime,
    receiveTime,
    travelTime,
    source,
    receiver,
    photonVelocity: scale(sub(receiver, source), 1 / travelTime),
  };
}

function bisectCrossing(clearance: (time: number) => number, left: number, right: number): number {
  let low = left;
  let high = right;
  for (let iteration = 0; iteration < 64; iteration += 1) {
    const middle = (low + high) / 2;
    // 根的两侧符号相反；始终把「间隙为正」的一侧收为 low。
    if (clearance(middle) > 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/**
 * 沿光的完整经过时段 [t_e, t_r] 检查运动遮挡体：
 * 每个采样时刻 t 同时取光子位置 P(t) 与遮挡体中心 C(t)，
 * 再用黄金分割细化最近接近时刻、二分求穿入/穿出根。
 */
export function inspectOcclusion(path: LightPath, occluder: LightOccluder): OcclusionReport {
  const start = path.emissionTime;
  const end = path.receiveTime;
  const radius = occluder.radius;
  const clearance = (time: number) =>
    length(sub(photonPosition(path, time), occluder.positionAt(time))) - radius;

  const samples = 480;
  let bestTime = start;
  let bestClearance = Number.POSITIVE_INFINITY;
  for (let index = 0; index <= samples; index += 1) {
    const time = start + ((end - start) * index) / samples;
    const value = clearance(time);
    if (value < bestClearance) {
      bestClearance = value;
      bestTime = time;
    }
  }

  // 在最密采样点附近做黄金分割细化（间隙函数对平滑运动是单谷的）。
  const step = (end - start) / samples;
  let goldenLow = Math.max(start, bestTime - step * 2);
  let goldenHigh = Math.min(end, bestTime + step * 2);
  const goldenRatio = (Math.sqrt(5) - 1) / 2;
  let gC = goldenHigh - goldenRatio * (goldenHigh - goldenLow);
  let gD = goldenLow + goldenRatio * (goldenHigh - goldenLow);
  for (let iteration = 0; iteration < 64; iteration += 1) {
    if (clearance(gC) < clearance(gD)) goldenHigh = gD;
    else goldenLow = gC;
    gC = goldenHigh - goldenRatio * (goldenHigh - goldenLow);
    gD = goldenLow + goldenRatio * (goldenHigh - goldenLow);
  }
  const closestTime = (goldenLow + goldenHigh) / 2;
  const minClearance = clearance(closestTime);

  // 扫描符号变化，求所有穿入/穿出时间窗。
  const contacts: ContactWindow[] = [];
  const rootSamples = 1200;
  let previousTime = start;
  let previousClearance = clearance(start);
  let openEnter: number | null = previousClearance <= 0 ? start : null;
  for (let index = 1; index <= rootSamples; index += 1) {
    const time = start + ((end - start) * index) / rootSamples;
    const currentClearance = clearance(time);
    if (previousClearance > 0 && currentClearance <= 0) {
      openEnter = bisectCrossing(clearance, previousTime, time);
    } else if (previousClearance <= 0 && currentClearance > 0 && openEnter !== null) {
      const exit = bisectCrossing(clearance, previousTime, time);
      contacts.push({ enter: openEnter, exit });
      openEnter = null;
    }
    previousTime = time;
    previousClearance = currentClearance;
  }
  if (openEnter !== null) contacts.push({ enter: openEnter, exit: end });

  const blocked = minClearance < -EPS || contacts.length > 0;
  const grazing = !blocked && minClearance <= GRAZE_CLEARANCE_LIMIT;
  return { blocked, grazing, minClearance, closestTime, contacts, sweepSamples: samples + 1 };
}

const CLEAR_REPORT: OcclusionReport = {
  blocked: false,
  grazing: false,
  minClearance: Number.POSITIVE_INFINITY,
  closestTime: 0,
  contacts: [],
  sweepSamples: 0,
};

/** 对「每道闪光 × 每个视点」求解光程并扫查全部遮挡体。 */
export function analyzeScenario(scenario: LightScenario): LightAnalysis {
  const observations: LightObservation[] = scenario.flashes.flatMap(flash =>
    scenario.observers.map(observer => {
      const path = solveLightPath(flash, observer, scenario.c);
      const inspections: OccluderInspection[] = scenario.occluders.map(occluder => ({
        occluder,
        report: inspectOcclusion(path, occluder),
      }));
      const sorted = [...inspections].sort(
        (a, b) => a.report.minClearance - b.report.minClearance,
      );
      const worst = sorted[0] ?? null;
      return {
        key: observationKey(flash.id, observer.id),
        flash,
        observer,
        path,
        occlusion: worst ? worst.report : CLEAR_REPORT,
        occluder: worst ? worst.occluder : null,
        inspections,
      };
    }),
  );
  return {
    observations,
    byKey: Object.fromEntries(observations.map(observation => [observation.key, observation])),
  };
}

/** 把时间窗格式化为紧凑的 T+ 区间，如「T+27.4 → T+28.6」。 */
export function formatContactWindow(window: ContactWindow): string {
  const tick = (value: number) => 'T+' + value.toFixed(1).padStart(5, '0');
  return `${tick(window.enter)} → ${tick(window.exit)}`;
}

/** 供画布/脚本复用的线性运动插值（遮挡体轨迹为直线漂移时）。 */
export function linearTrajectory(anchor: Vec, velocity: Vec, referenceTime: number) {
  return (time: number): Vec => add(anchor, scale(velocity, time - referenceTime));
}
