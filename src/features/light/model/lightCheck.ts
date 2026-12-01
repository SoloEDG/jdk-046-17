import type { ActiveOrder, FlightEvent, FlightFrame, Voyage } from '../../../shared/document';
import { add, blend, mix, scale, sub, vec, type Vec } from '../../../shared/geometry';
import {
  LIGHT_SPEED,
  observationKey,
  photonPosition,
  solveLightPath,
  type LightAnalysis,
  type LightObserver,
  type LightOccluder,
  type LightScenario,
  type LightObservation,
} from '../../../shared/light';
import { formatTime } from '../../../shared/time';
import { portState } from '../../orbits/lib/ephemeris';
import { sampleVoyage } from '../../replay/lib/sample';

/**
 * 光讯校验航次 FL-046（任务指定的验证航次）：
 *
 *   近端舷窗（随行观测艇，距船约 17u）：两次闪光全程无遮挡，都能看清；
 *   远端母港（曙光港望远镜，随母港轨道运动）：
 *     - 第一闪 T+24.0 发出，光路在 T+27.4–T+28.6 被漂移遮挡体穿入盘体，被挡；
 *     - 第二闪 T+62.0 发出，光路在 T+65.9 最近时距遮挡边缘仅约 0.8u，
 *       刚好绕开遮挡边缘（擦边可见），接收刻度约 T+70.6。
 *
 * 遮挡体沿直线漂移，其两个锚点由「第一闪光路在 T+28 的光子点」与
 * 「第二闪光路在 T+66 的光子点沿法线偏移 14u」反解得到，因此几何结论
 * 由 shared/light 的同一套扫查代码重新计算，而不是硬编码判定结果。
 */

export const CHECK_VOYAGE_ID = 46;
export const CHECK_FLASH_1_TIME = 24;
export const CHECK_FLASH_2_TIME = 62;
export const CHECK_GRAZE_ANCHOR_TIME = 66;
export const CHECK_CONTACT_ANCHOR_TIME = 28;
export const OCCLUDER_RADIUS = 13;
/** 第二闪擦边锚点处，遮挡体中心相对光路法线的偏移（略大于半径，留出 ~0.8u 间隙）。 */
const GRAZE_NORMAL_OFFSET = 14;
/** 近端舷窗相对飞船的固定偏移（指向远离母港/遮挡体的一侧）。 */
const NEAR_PORTHOLE_OFFSET: Vec = vec(-17, 7);
const FRAME_END = 108;

const CHECK_ORDER: ActiveOrder = {
  id: 'light-check-046',
  title: '光讯校验航次 · 两闪与移动遮挡',
  origin: 'dawn',
  target: 'jade',
  cargoIds: ['medicine'],
  duration: 150,
  reward: 0,
  deadline: 150,
};

const CHECK_EVENTS: readonly FlightEvent[] = [
  { time: 12, kind: 'launch', label: '离港点火 · 曙光港' },
  { time: CHECK_FLASH_1_TIME, kind: 'flash', label: '闪光一 · 离港应答信标' },
  { time: 44, kind: 'burn', label: '中途修正点火' },
  { time: CHECK_FLASH_2_TIME, kind: 'flash', label: '闪光二 · 航线平安信标' },
  { time: FRAME_END, kind: 'dock', label: '交会制动 · 靠泊翡翠站' },
];

/** 航迹关键帧：t=0/12 跟随曙光港停泊，之后沿设计航线经过两次闪光船位。 */
const TRACK_KEYS: readonly { t: number; p: Vec }[] = [
  { t: 0, p: portState('dawn', 0).position },
  { t: 12, p: portState('dawn', 12).position },
  { t: CHECK_FLASH_1_TIME, p: vec(-150, -30) },
  { t: 44, p: vec(-138, 18) },
  { t: CHECK_FLASH_2_TIME, p: vec(-120, 60) },
  { t: 84, p: vec(-108, 78) },
  { t: FRAME_END, p: portState('jade', FRAME_END).position },
];

function keyPosition(time: number): Vec {
  if (time <= TRACK_KEYS[0].t) return TRACK_KEYS[0].p;
  for (let index = 0; index < TRACK_KEYS.length - 1; index += 1) {
    const before = TRACK_KEYS[index];
    const after = TRACK_KEYS[index + 1];
    if (time >= before.t && time <= after.t) {
      return blend(before.p, after.p, (time - before.t) / (after.t - before.t));
    }
  }
  return TRACK_KEYS.at(-1)!.p;
}

function fuelAt(time: number): number {
  if (time < 12) return 95;
  if (time <= 44) return mix(88, 84, (time - 12) / 32);
  return mix(84, 82, Math.min(1, (time - 44) / (FRAME_END - 44)));
}

function buildFrames(): FlightFrame[] {
  const frames: FlightFrame[] = [];
  for (let time = 0; time <= FRAME_END; time += 1) {
    const position = keyPosition(time);
    const previous = keyPosition(Math.max(0, time - 1));
    const next = keyPosition(Math.min(FRAME_END, time + 1));
    const span = Math.min(FRAME_END, time + 1) - Math.max(0, time - 1) || 1;
    frames.push({
      time,
      position,
      velocity: scale(sub(next, previous), 1 / span),
      fuel: fuelAt(time),
      mass: 15.4,
    });
  }
  return frames;
}

export function createLightCheckVoyage(): Voyage {
  const frames = buildFrames();
  const voyage: Voyage = {
    id: CHECK_VOYAGE_ID,
    origin: 'dawn',
    order: CHECK_ORDER,
    frames,
    events: CHECK_EVENTS,
    result: 'delivered',
    reward: 0,
  };

  // 所有「较早船位」都通过回放采样在发光时刻取值，与播放器共用同一插值。
  const shipAt = (time: number): Vec => sampleVoyage(voyage, time).position;

  const nearObserver: LightObserver = {
    id: 'near',
    name: '近端舷窗',
    detail: '随行观测艇 · 舷窗',
    color: '#86d7ae',
    positionAt: time => add(shipAt(time), NEAR_PORTHOLE_OFFSET),
  };
  const farObserver: LightObserver = {
    id: 'far',
    name: '远端母港',
    detail: '曙光港 · 望远镜',
    color: '#72c9ed',
    positionAt: time => portState('dawn', time).position,
  };

  const flashes: LightScenario['flashes'] = [
    { id: 'f1', time: CHECK_FLASH_1_TIME, label: '第一闪 · 离港应答', sourceAt: shipAt },
    { id: 'f2', time: CHECK_FLASH_2_TIME, label: '第二闪 · 航线报安', sourceAt: shipAt },
  ];

  // 用远港光路反解遮挡体的直线漂移锚点，使首闪被挡、次闪擦边。
  const firstFarPath = solveLightPath(flashes[0], farObserver, LIGHT_SPEED);
  const secondFarPath = solveLightPath(flashes[1], farObserver, LIGHT_SPEED);
  const contactAnchorPoint = photonPosition(firstFarPath, CHECK_CONTACT_ANCHOR_TIME);
  const grazeAnchorPoint = photonPosition(secondFarPath, CHECK_GRAZE_ANCHOR_TIME);
  const rayDirection = scale(
    sub(secondFarPath.receiver, secondFarPath.source),
    1 / Math.hypot(
      secondFarPath.receiver.x - secondFarPath.source.x,
      secondFarPath.receiver.y - secondFarPath.source.y,
    ),
  );
  const rayNormal: Vec = vec(-rayDirection.y, rayDirection.x);
  const grazeCenterAnchor = add(grazeAnchorPoint, scale(rayNormal, GRAZE_NORMAL_OFFSET));
  const driftVelocity = scale(
    sub(grazeCenterAnchor, contactAnchorPoint),
    1 / (CHECK_GRAZE_ANCHOR_TIME - CHECK_CONTACT_ANCHOR_TIME),
  );

  const occluder: LightOccluder = {
    id: 'drift',
    name: '漂移遮挡体',
    radius: OCCLUDER_RADIUS,
    color: '#e99d8e',
    positionAt: time => add(contactAnchorPoint, scale(driftVelocity, time - CHECK_CONTACT_ANCHOR_TIME)),
  };

  const scenario: LightScenario = {
    c: LIGHT_SPEED,
    observers: [nearObserver, farObserver],
    occluders: [occluder],
    flashes,
    grazeKey: observationKey('f2', 'far'),
  };
  voyage.light = scenario;
  return voyage;
}

export interface LightCheckItem {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface LightCheckVerdict {
  items: readonly LightCheckItem[];
  allPassed: boolean;
  grazeObservation: LightObservation;
  blockedObservation: LightObservation;
}

const tick = (time: number) => formatTime(time);

/** 按任务的验收口径核对：近景两闪可见、远港首闪被挡、远港次闪擦边。 */
export function evaluateLightCheck(analysis: LightAnalysis): LightCheckVerdict {
  const nearFirst = analysis.byKey[observationKey('f1', 'near')];
  const nearSecond = analysis.byKey[observationKey('f2', 'near')];
  const farFirst = analysis.byKey[observationKey('f1', 'far')];
  const farSecond = analysis.byKey[observationKey('f2', 'far')];

  const nearClear = (observation: LightObservation) =>
    !observation.occlusion.blocked && observation.occlusion.minClearance > 20;
  const items: LightCheckItem[] = [
    {
      id: 'near-f1',
      label: '近端舷窗 · 第一闪清晰可见',
      ok: Boolean(nearFirst && nearClear(nearFirst)),
      detail: nearFirst
        ? `接收 ${tick(nearFirst.path.receiveTime)} · 最近间隙 +${nearFirst.occlusion.minClearance.toFixed(1)}u`
        : '缺少观测',
    },
    {
      id: 'near-f2',
      label: '近端舷窗 · 第二闪清晰可见',
      ok: Boolean(nearSecond && nearClear(nearSecond)),
      detail: nearSecond
        ? `接收 ${tick(nearSecond.path.receiveTime)} · 最近间隙 +${nearSecond.occlusion.minClearance.toFixed(1)}u`
        : '缺少观测',
    },
    {
      id: 'far-f1-blocked',
      label: '远端母港 · 第一闪被运动遮挡体挡下',
      ok: Boolean(farFirst && farFirst.occlusion.blocked && farFirst.occlusion.contacts.length > 0),
      detail: farFirst && farFirst.occlusion.contacts[0]
        ? `遮挡段 ${tick(farFirst.occlusion.contacts[0].enter)} → ${tick(farFirst.occlusion.contacts.at(-1)!.exit)} · 最深间隙 ${farFirst.occlusion.minClearance.toFixed(1)}u`
        : '未检出遮挡',
    },
    {
      id: 'far-f2-graze',
      label: '远端母港 · 第二闪刚绕开遮挡边缘',
      ok: Boolean(
        farSecond &&
          !farSecond.occlusion.blocked &&
          farSecond.occlusion.grazing &&
          farSecond.occlusion.minClearance > 0,
      ),
      detail: farSecond
        ? `擦边时刻 ${tick(farSecond.occlusion.closestTime)} · 最近间隙 +${farSecond.occlusion.minClearance.toFixed(1)}u · 接收 ${tick(farSecond.path.receiveTime)}`
        : '未检出擦边',
    },
  ];

  return {
    items,
    allPassed: items.every(item => item.ok),
    grazeObservation: farSecond,
    blockedObservation: farFirst,
  };
}
