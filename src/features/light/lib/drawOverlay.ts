import type { LightObservation } from '../../../shared/light';
import { photonPosition } from '../../../shared/light';
import { length, sub } from '../../../shared/geometry';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../../orbits/lib/field';
import type { Camera, LightCanvasState } from './camera';

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const tick = (time: number) => 'T+' + time.toFixed(1).padStart(5, '0');

function rgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function roundedRect(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

interface ViewRect { minX: number; minY: number; maxX: number; maxY: number }
let activeView: ViewRect | null = null;

/** 带深色底的刻度标签；字号/内边距按 zoom 反算，保证屏幕上尺寸恒定。 */
function pill(ctx: Ctx, text: string, x: number, y: number, color: string,
  unit: number, options: { align?: 'center' | 'left'; fontScale?: number; cull?: boolean } = {}) {
  const fontSize = 10.5 * unit * (options.fontScale ?? 1);
  ctx.font = `600 ${fontSize}px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`;
  const textWidth = ctx.measureText(text).width;
  const padX = 5 * unit;
  const height = 15 * unit;
  const width = textWidth + padX * 2;
  const left = options.align === 'left' ? x : x - width / 2;
  const top = y - height / 2;
  // 标签矩形若超出相机可见区域就整块跳过，避免文字被画布边缘切成半行。
  if (options.cull !== false && activeView) {
    const inside = left >= activeView.minX && left + width <= activeView.maxX
      && top >= activeView.minY && top + height <= activeView.maxY;
    if (!inside) return;
  }
  roundedRect(ctx, left, top, width, height, 3 * unit);
  ctx.fillStyle = 'rgba(8,14,17,0.85)';
  ctx.fill();
  ctx.strokeStyle = rgba(color, 0.55);
  ctx.lineWidth = unit;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, left + padX, y + 0.5 * unit);
}

function drawImpact(ctx: Ctx, point: { x: number; y: number }, color: string, unit: number) {
  ctx.beginPath();
  ctx.arc(point.x, point.y, 5 * unit + 1.5, 0, TAU);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6 * unit;
  ctx.stroke();
  const r = 3.2 * unit;
  ctx.beginPath();
  ctx.moveTo(point.x - r, point.y - r);
  ctx.lineTo(point.x + r, point.y + r);
  ctx.moveTo(point.x + r, point.y - r);
  ctx.lineTo(point.x - r, point.y + r);
  ctx.stroke();
}

function arrowHead(ctx: Ctx, from: { x: number; y: number }, to: { x: number; y: number },
  fraction: number, color: string, unit: number) {
  const x = from.x + (to.x - from.x) * fraction;
  const y = from.y + (to.y - from.y) * fraction;
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const size = 5 * unit;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.8, size * 0.62);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.8, -size * 0.62);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * 在已施加星图相机变换的 ctx 上绘制光讯解释层：
 * 光程线段、发光/接收刻度点、运动遮挡体（当前位置 + 关键扫查幽灵）、
 * 沿经过时段移动的光子，以及擦边/遮挡标注。
 */
export function drawLightOverlay(ctx: Ctx, state: LightCanvasState, time: number, camera: Camera) {
  const zoom = camera.zoom;
  const unit = 1 / zoom; // 1 个屏幕像素对应的世界坐标单位
  activeView = {
    minX: camera.centerX - FIELD_WIDTH / 2 / zoom,
    maxX: camera.centerX + FIELD_WIDTH / 2 / zoom,
    minY: camera.centerY - FIELD_HEIGHT / 2 / zoom,
    maxY: camera.centerY + FIELD_HEIGHT / 2 / zoom,
  };
  const { scenario, analysis } = state;
  const focusKey = state.focus ?? scenario.grazeKey ?? null;
  const observations = analysis.observations;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1) 遮挡体全程漂移轨迹（虚线）。
  for (const occluder of scenario.occluders) {
    ctx.beginPath();
    const segments = 150;
    for (let index = 0; index <= segments; index += 1) {
      const t = state.spanStart + ((state.spanEnd - state.spanStart) * index) / segments;
      const point = occluder.positionAt(t);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.strokeStyle = rgba(occluder.color, 0.3);
    ctx.lineWidth = 1.2 * unit;
    ctx.setLineDash([2 * unit, 5 * unit]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 2) 每条「闪光 × 视点」的理想光程。
  for (const observation of observations) {
    const { path, observer, occlusion } = observation;
    const focused = observation.key === focusKey;
    const rayColor = occlusion.blocked ? '#e99d8e' : occlusion.grazing ? '#e9b868' : observer.color;
    ctx.beginPath();
    ctx.moveTo(path.source.x, path.source.y);
    ctx.lineTo(path.receiver.x, path.receiver.y);
    if (occlusion.blocked) {
      ctx.strokeStyle = rgba('#e99d8e', focused ? 0.95 : 0.7);
      ctx.setLineDash([7 * unit, 5 * unit]);
    } else if (occlusion.grazing) {
      ctx.strokeStyle = rgba('#e9b868', focused ? 1 : 0.85);
      ctx.setLineDash([]);
      ctx.shadowColor = 'rgba(233,184,104,0.55)';
      ctx.shadowBlur = focused ? 10 : 5;
    } else {
      ctx.strokeStyle = rgba(observer.color, focused ? 0.95 : 0.45);
      ctx.setLineDash([]);
    }
    ctx.lineWidth = (focused ? 2.2 : 1.3) * unit;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    arrowHead(ctx, path.source, path.receiver, 0.52, rayColor, unit);

    // 穿入/穿出位置标记。
    for (const window of occlusion.contacts) {
      for (const contactTime of [window.enter, window.exit]) {
        const point = photonPosition(path, contactTime);
        ctx.beginPath();
        ctx.arc(point.x, point.y, 2.6 * unit + 1.2, 0, TAU);
        ctx.fillStyle = '#ffb3a4';
        ctx.fill();
      }
    }
  }

  // 3) 遮挡体的关键扫查幽灵（最近接近时刻的盘体位置）与当前盘体。
  for (const occluder of scenario.occluders) {
    const related = observations.filter(o => o.occluder?.id === occluder.id);
    for (const observation of related) {
      const report = observation.occlusion;
      if (report.sweepSamples === 0) continue;
      const ghostTime = report.closestTime;
      const center = occluder.positionAt(ghostTime);
      const ghostColor = report.blocked ? '#e99d8e' : '#e9b868';
      ctx.beginPath();
      ctx.arc(center.x, center.y, occluder.radius, 0, TAU);
      ctx.strokeStyle = rgba(ghostColor, observation.key === focusKey ? 0.75 : 0.4);
      ctx.lineWidth = 1.4 * unit;
      ctx.setLineDash([4 * unit, 4 * unit]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const current = occluder.positionAt(time);
    ctx.beginPath();
    ctx.arc(current.x, current.y, occluder.radius, 0, TAU);
    ctx.fillStyle = 'rgba(12,10,9,0.94)';
    ctx.fill();
    ctx.strokeStyle = occluder.color;
    ctx.lineWidth = 1.8 * unit;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(current.x, current.y, occluder.radius - 3, 0, TAU);
    ctx.strokeStyle = rgba(occluder.color, 0.28);
    ctx.lineWidth = 1 * unit;
    ctx.stroke();
    // 名称放在盘体下方，避开擦边标注与光路。
    pill(ctx, occluder.name, current.x, current.y + occluder.radius + 12 * unit,
      occluder.color, unit, { fontScale: 0.95 });
  }

  // 4) 发光刻度点（每道闪光一个，取任一观测的同源船位）。
  for (const flash of scenario.flashes) {
    const observation = observations.find(item => item.flash.id === flash.id);
    if (!observation) continue;
    const source = observation.path.source;
    ctx.save();
    ctx.translate(source.x, source.y);
    ctx.rotate(Math.PI / 4);
    const diamond = 5.2;
    ctx.beginPath();
    ctx.rect(-diamond / 2, -diamond / 2, diamond, diamond);
    ctx.fillStyle = '#f2c887';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,4,0.9)';
    ctx.lineWidth = 1.2 * unit;
    ctx.stroke();
    ctx.restore();
    pill(ctx, `发光 ${tick(flash.time)}`, source.x, source.y - 13, '#f2c887', unit);
  }

  // 5) 接收端点环（O(t_r)），聚焦观测附带接收刻度标签。
  for (const observation of observations) {
    const { path, observer } = observation;
    const focused = observation.key === focusKey;
    ctx.beginPath();
    ctx.arc(path.receiver.x, path.receiver.y, (focused ? 6 : 4.2) * unit + 1.5, 0, TAU);
    ctx.fillStyle = 'rgba(8,14,17,0.9)';
    ctx.fill();
    ctx.strokeStyle = observer.color;
    ctx.lineWidth = (focused ? 2 : 1.4) * unit;
    ctx.stroke();
    if (focused) {
      // 被挡光路的接触结论标签在光路中段，接收标签放到接收点上方避让；
      // 畅通/擦边光路的接收标签放在接收点下方。
      const receiveLabelY = observation.occlusion.blocked
        ? path.receiver.y - 17 * unit
        : path.receiver.y + 17 * unit;
      pill(ctx, `接收 ${tick(path.receiveTime)}`, path.receiver.x, receiveLabelY,
        observer.color, unit);
    }
  }

  // 6) 观察者当前位置标记（与接收端点区分：O(t) vs O(t_r)）。
  for (const observer of scenario.observers) {
    const position = observer.positionAt(time);
    if (observer.id === 'near') {
      ctx.beginPath();
      ctx.arc(position.x, position.y, 7 * unit + 2, 0, TAU);
      ctx.fillStyle = 'rgba(10,20,17,0.92)';
      ctx.fill();
      ctx.strokeStyle = observer.color;
      ctx.lineWidth = 2 * unit;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(position.x, position.y, 2.2 * unit + 0.6, 0, TAU);
      ctx.fillStyle = observer.color;
      ctx.fill();
      pill(ctx, '近端舷窗', position.x, position.y + 15 * unit, observer.color, unit, { fontScale: 0.92 });
    } else {
      // 母港就是轨道上的曙光港：在其当前位置加望远镜环。
      ctx.beginPath();
      ctx.arc(position.x, position.y, 9.5, 0, TAU);
      ctx.strokeStyle = rgba(observer.color, 0.9);
      ctx.lineWidth = 1.6 * unit;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(position.x - 13, position.y);
      ctx.lineTo(position.x - 10, position.y);
      ctx.moveTo(position.x + 10, position.y);
      ctx.lineTo(position.x + 13, position.y);
      ctx.moveTo(position.x, position.y - 13);
      ctx.lineTo(position.x, position.y - 10);
      ctx.moveTo(position.x, position.y + 10);
      ctx.lineTo(position.x, position.y + 13);
      ctx.stroke();
      if (state.view === 'far') {
        pill(ctx, '远端母港望远镜', position.x + 8 * unit, position.y + 22 * unit, observer.color, unit,
          { align: 'left', fontScale: 0.92 });
      }
    }
  }

  // 7) 聚焦擦边观测：间隙连线 + 短标注 + 引导线。
  const focusedObservation: LightObservation | undefined =
    observations.find(item => item.key === focusKey);
  if (focusedObservation && focusedObservation.occluder && focusedObservation.occlusion.sweepSamples > 0) {
    const report = focusedObservation.occlusion;
    const closestPhoton = photonPosition(focusedObservation.path, report.closestTime);
    const center = focusedObservation.occluder.positionAt(report.closestTime);
    const distance = length(sub(closestPhoton, center));
    if (!report.blocked && distance > focusedObservation.occluder.radius) {
      const radius = focusedObservation.occluder.radius;
      const rim = {
        x: center.x + ((closestPhoton.x - center.x) / distance) * radius,
        y: center.y + ((closestPhoton.y - center.y) / distance) * radius,
      };
      ctx.beginPath();
      ctx.moveTo(closestPhoton.x, closestPhoton.y);
      ctx.lineTo(rim.x, rim.y);
      ctx.strokeStyle = '#ffd98a';
      ctx.lineWidth = 1.6 * unit;
      ctx.setLineDash([3 * unit, 3 * unit]);
      ctx.stroke();
      ctx.setLineDash([]);

      const gapMid = { x: (closestPhoton.x + rim.x) / 2, y: (closestPhoton.y + rim.y) / 2 };
      const tagX = gapMid.x;
      const tagY = gapMid.y - 26;
      ctx.beginPath();
      ctx.moveTo(tagX, tagY + 8 * unit);
      ctx.lineTo(gapMid.x, gapMid.y - 2);
      ctx.strokeStyle = rgba('#ffd98a', 0.8);
      ctx.lineWidth = 1 * unit;
      ctx.setLineDash([2 * unit, 3 * unit]);
      ctx.stroke();
      ctx.setLineDash([]);
      pill(ctx, `擦边 +${report.minClearance.toFixed(1)}u · ${tick(report.closestTime)}`,
        tagX, tagY, '#ffd98a', unit, { fontScale: 0.95 });
    }
  }

  // 8) 被挡观测的结论标签（首闪 → 远端母港）。
  //    聚焦行的完整遮挡窗在右侧读数中给出，图上只保留其接收标签与冲击标记，
  //    避免宽标签在紧凑几何里互相压盖；非聚焦的被挡光路仍显示结论标签，
  //    以便在擦边检查点同屏解释「另一侧首闪为何被挡」。
  for (const observation of observations) {
    if (!observation.occlusion.blocked || observation.occlusion.contacts.length === 0) continue;
    if (observation.key === focusKey) continue;
    const window = observation.occlusion.contacts[0];
    const midTime = (window.enter + window.exit) / 2;
    const point = photonPosition(observation.path, midTime);
    const head = observation.flash.label.includes('一') ? '首闪被挡' : '闪光被挡';
    pill(ctx, `${head} · ${tick(window.enter)}–${tick(window.exit)}`,
      point.x, point.y - 18 * unit, '#ffb3a4', unit, { fontScale: 0.92 });
  }

  // 9) 沿经过时段移动的光子（回放时钟 T 决定其位置）。
  //    被挡光路的光子在首个穿入时刻即被遮挡体吸收，停在接触点，不再抵达眼睛。
  for (const observation of observations) {
    const { path, observer, occlusion } = observation;
    const focused = observation.key === focusKey;
    if (time < path.emissionTime) {
      ctx.beginPath();
      ctx.arc(path.source.x, path.source.y, 3 * unit, 0, TAU);
      ctx.strokeStyle = rgba('#f2c887', 0.5);
      ctx.lineWidth = 1.2 * unit;
      ctx.stroke();
      continue;
    }
    const firstContact = occlusion.blocked && occlusion.contacts.length > 0
      ? occlusion.contacts[0].enter
      : null;
    const photonClock = firstContact !== null ? Math.min(time, firstContact) : time;
    const photon = photonPosition(path, photonClock);
    const trailStart = Math.max(path.emissionTime, photonClock - Math.min(1.6, path.travelTime * 0.18));
    const trailPoint = photonPosition(path, trailStart);
    const photonColor = occlusion.blocked ? '#ffb3a4' : occlusion.grazing ? '#ffd98a' : observer.color;
    ctx.beginPath();
    ctx.moveTo(trailPoint.x, trailPoint.y);
    ctx.lineTo(photon.x, photon.y);
    ctx.strokeStyle = rgba(photonColor, 0.55);
    ctx.lineWidth = (focused ? 2.4 : 1.6) * unit;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(photon.x, photon.y, (focused ? 4 : 2.8) * unit + 0.8, 0, TAU);
    ctx.fillStyle = photonColor;
    ctx.shadowColor = photonColor;
    ctx.shadowBlur = focused ? 12 : 6;
    ctx.fill();
    ctx.shadowBlur = 0;

    if (firstContact !== null && time >= firstContact) {
      drawImpact(ctx, photon, '#ffb3a4', unit);
    } else if (!occlusion.blocked && time >= path.receiveTime) {
      ctx.beginPath();
      ctx.arc(path.receiver.x, path.receiver.y, (focused ? 8 : 6) * unit + 2, 0, TAU);
      ctx.strokeStyle = rgba(observer.color, 0.8);
      ctx.lineWidth = 1.4 * unit;
      ctx.stroke();
    }
  }

  ctx.restore();
  activeView = null;
}
