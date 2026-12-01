/**
 * 画布解释层的无头冒烟测试：用 Proxy 模拟 CanvasRenderingContext2D，
 * 在所有相机视角与整条回放时钟上调用 drawLightOverlay，
 * 捕获任何运行时异常（未定义引用、错误坐标等）。
 *
 * 运行：npm run smoke:draw
 */
import { createLightCheckVoyage } from '../src/features/light/model/lightCheck';
import { analyzeScenario } from '../src/shared/light';
import { computeLightCamera, type LightViewMode } from '../src/features/light/lib/camera';
import { drawLightOverlay } from '../src/features/light/lib/drawOverlay';

function mockContext() {
  const store: Record<string, unknown> = {};
  return new Proxy(store, {
    get(target, property) {
      if (property === 'measureText') return () => ({ width: 42, actualBoundingBoxAscent: 8 });
      if (property in target) return target[property as string];
      return () => undefined;
    },
    set(target, property, value) {
      target[property as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const voyage = createLightCheckVoyage();
const scenario = voyage.light!;
const analysis = analyzeScenario(scenario);
const views: LightViewMode[] = ['overview', 'near', 'far'];
const focuses: (string | null)[] = [null, scenario.grazeKey!, 'f1::far', 'f2::near'];

let calls = 0;
for (const view of views) {
  for (const focus of focuses) {
    const state = {
      scenario, analysis, view, focus,
      spanStart: voyage.frames[0].time,
      spanEnd: voyage.frames.at(-1)!.time,
    };
    const camera = computeLightCamera(state);
    for (let time = 0; time <= 108; time += 0.5) {
      const ctx = mockContext();
      drawLightOverlay(ctx, state, time, camera);
      calls += 1;
    }
  }
}
console.log(`drawLightOverlay 冒烟通过：${calls} 次绘制（3 视角 × 4 聚焦 × 217 时钟点）无异常`);

// 相机边界合理性
for (const view of views) {
  const camera = computeLightCamera({ scenario, analysis, view, focus: null, spanStart: 0, spanEnd: 108 });
  console.log(`camera ${view}: center=(${camera.centerX.toFixed(1)}, ${camera.centerY.toFixed(1)}) zoom=${camera.zoom.toFixed(2)}`);
  if (!Number.isFinite(camera.zoom) || camera.zoom <= 0) throw new Error(`bad camera for ${view}`);
}
