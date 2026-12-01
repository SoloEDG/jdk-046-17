import type { LightAnalysis, LightScenario } from '../../../shared/light';
import { clamp } from '../../../shared/time';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../../orbits/lib/field';
import type { Vec } from '../../../shared/geometry';

/** 星图相机视角：总览航图 / 近端舷窗 / 远端母港。 */
export type LightViewMode = 'overview' | 'near' | 'far';

export interface LightCanvasState {
  scenario: LightScenario;
  analysis: LightAnalysis;
  view: LightViewMode;
  /** 聚焦观测键 `${flashId}::${observerId}`，null 时回退到 scenario.grazeKey。 */
  focus: string | null;
  /** 回放帧时间范围，用于画遮挡体全程轨迹。 */
  spanStart: number;
  spanEnd: number;
}

export interface Camera {
  centerX: number;
  centerY: number;
  zoom: number;
}

function fitCamera(points: readonly Vec[], screenPaddingX: number, screenPaddingY: number,
  minZoom: number, maxZoom: number): Camera {
  const minX = Math.min(...points.map(point => point.x));
  const maxX = Math.max(...points.map(point => point.x));
  const minY = Math.min(...points.map(point => point.y));
  const maxY = Math.max(...points.map(point => point.y));
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const zoom = clamp(
    Math.min((FIELD_WIDTH - screenPaddingX * 2) / width, (FIELD_HEIGHT - screenPaddingY * 2) / height),
    minZoom,
    maxZoom,
  );
  return { centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2, zoom };
}

/**
 * 把选定视角映射到星图相机：
 * overview 保持原有全图（原点、1:1）；
 * near/far 分别框住对应视点的全部光程几何，让舷窗/母港视角成为可检查的特写。
 */
export function computeLightCamera(state: LightCanvasState): Camera {
  if (state.view === 'overview') return { centerX: 0, centerY: 0, zoom: 1 };
  const observerId = state.view === 'near' ? 'near' : 'far';
  const points = state.analysis.observations
    .filter(observation => observation.observer.id === observerId)
    .flatMap(observation => [observation.path.source, observation.path.receiver]);
  if (points.length === 0) return { centerX: 0, centerY: 0, zoom: 1 };
  if (state.view === 'near') {
    return fitCamera(points, 96, 70, 0.9, 3.2);
  }
  return fitCamera(points, 120, 84, 0.85, 2.1);
}
