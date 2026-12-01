/**
 * 光讯校验航次 FL-046 的数值验收脚本（不依赖浏览器）。
 *
 * 运行：
 *   npx esbuild scripts/verify-light.ts --bundle --platform=node --format=esm \
 *     --outfile=node_modules/.cache/verify-light.mjs && node node_modules/.cache/verify-light.mjs
 * 或：npm run verify:light
 */
import { analyzeScenario } from '../src/shared/light';
import { sampleVoyage } from '../src/features/replay/lib/sample';
import { createLightCheckVoyage, evaluateLightCheck } from '../src/features/light/model/lightCheck';
import { formatTime } from '../src/shared/time';
import { length, sub } from '../src/shared/geometry';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  if (!condition) failures += 1;
}

const voyage = createLightCheckVoyage();
const scenario = voyage.light!;
const analysis = analyzeScenario(scenario);
const verdict = evaluateLightCheck(analysis);

console.log(`\n=== 光讯校验航次 FL-${voyage.id} ===`);
console.log(`闪光事件: ${voyage.events.filter(e => e.kind === 'flash').map(e => `${formatTime(e.time)} ${e.label}`).join(' | ')}`);
console.log(`光速 c = ${scenario.c} u/t；遮挡体半径 = ${scenario.occluders[0].radius} u\n`);

const keys = ['f1::near', 'f1::far', 'f2::near', 'f2::far'] as const;
for (const key of keys) {
  const o = analysis.byKey[key];
  const eq = Math.abs((o.path.receiveTime - o.path.emissionTime)
    - length(sub(o.path.source, o.observer.positionAt(o.path.receiveTime))) / scenario.c);
  console.log(`[${key}] 发光 ${formatTime(o.path.emissionTime)} @ (${o.path.source.x.toFixed(1)}, ${o.path.source.y.toFixed(1)})`);
  console.log(`        接收 ${formatTime(o.path.receiveTime)} Δt=${o.path.travelTime.toFixed(2)}  O(t_r)=(${o.path.receiver.x.toFixed(1)}, ${o.path.receiver.y.toFixed(1)})`);
  console.log(`        遮挡: blocked=${o.occlusion.blocked} grazing=${o.occlusion.grazing} minClearance=${o.occlusion.minClearance.toFixed(2)}u @ ${formatTime(o.occlusion.closestTime)} contacts=[${o.occlusion.contacts.map(w => `${w.enter.toFixed(2)}-${w.exit.toFixed(2)}`).join(', ')}]`);
  check(`${key} 有限光速方程残差 < 1e-7`, eq < 1e-7, `residual=${eq.toExponential(2)}`);

  // 接收时刻必须使用发光时的较早船位（与回放采样一致）。
  const sampledSource = sampleVoyage(voyage, o.path.emissionTime).position;
  check(`${key} 光源位置 = 回放于发光时刻的较早船位`,
    Math.abs(sampledSource.x - o.path.source.x) < 1e-9 && Math.abs(sampledSource.y - o.path.source.y) < 1e-9,
    `S=(${o.path.source.x.toFixed(2)},${o.path.source.y.toFixed(2)})`);
}

const near1 = analysis.byKey['f1::near'];
const near2 = analysis.byKey['f2::near'];
const far1 = analysis.byKey['f1::far'];
const far2 = analysis.byKey['f2::far'];

console.log('\n=== 验收口径 ===');
check('近端舷窗看清第一闪（无遮挡且间隙充裕）', !near1.occlusion.blocked && near1.occlusion.minClearance > 20,
  `minClearance=+${near1.occlusion.minClearance.toFixed(1)}u, 接收 ${formatTime(near1.path.receiveTime)}`);
check('近端舷窗看清第二闪（无遮挡且间隙充裕）', !near2.occlusion.blocked && near2.occlusion.minClearance > 20,
  `minClearance=+${near2.occlusion.minClearance.toFixed(1)}u, 接收 ${formatTime(near2.path.receiveTime)}`);
check('远端母港首闪被运动遮挡体挡下', far1.occlusion.blocked && far1.occlusion.contacts.length > 0,
  `遮挡段 ${far1.occlusion.contacts[0].enter.toFixed(2)}–${far1.occlusion.contacts.at(-1)!.exit.toFixed(2)}, 最深 ${far1.occlusion.minClearance.toFixed(1)}u, 接收 ${formatTime(far1.path.receiveTime)}`);
check('远端母港第二闪擦边可见（间隙 0~3u，未穿入）',
  !far2.occlusion.blocked && far2.occlusion.grazing && far2.occlusion.minClearance > 0 && far2.occlusion.minClearance < 3,
  `最近间隙 +${far2.occlusion.minClearance.toFixed(2)}u @ ${formatTime(far2.occlusion.closestTime)}，接收 ${formatTime(far2.path.receiveTime)}`);
check('擦边时刻落在第二闪光程区间内',
  far2.occlusion.closestTime > far2.path.emissionTime && far2.occlusion.closestTime < far2.path.receiveTime,
  `t_g=${far2.occlusion.closestTime.toFixed(2)} ∈ [${far2.path.emissionTime}, ${far2.path.receiveTime.toFixed(2)}]`);
check('UI 判定结论 allPassed', verdict.allPassed, verdict.items.map(i => `${i.ok ? '✓' : '✗'}${i.id}`).join(' '));

// 关键反例：只在发光时刻或接收时刻检查遮挡都会漏掉首闪——必须沿经过时段扫查运动遮挡体。
const occ = scenario.occluders[0];
const clearanceAtEmission = length(sub(far1.path.source, occ.positionAt(far1.path.emissionTime))) - occ.radius;
const clearanceAtReception = length(sub(far1.path.receiver, occ.positionAt(far1.path.receiveTime))) - occ.radius;
console.log(`\n=== 为什么必须沿时段扫查 ===`);
console.log(`首闪光路：发光时刻单点间隙 ${clearanceAtEmission.toFixed(1)}u；接收时刻单点间隙 ${clearanceAtReception.toFixed(1)}u；全程扫查最小间隙 ${far1.occlusion.minClearance.toFixed(1)}u`);
check('端点单点检查会误判首闪畅通（发光点）', clearanceAtEmission > 0, `at t_e clearance=${clearanceAtEmission.toFixed(1)}`);
check('端点单点检查会误判首闪畅通（接收点）', clearanceAtReception > 0, `at t_r clearance=${clearanceAtReception.toFixed(1)}`);
check('全程耦合扫查检出遮挡', far1.occlusion.blocked, `sweep=${far1.occlusion.sweepSamples} samples`);

console.log(`\n擦边定位按钮应跳转的回放时钟：${formatTime(far2.occlusion.closestTime)}`);
console.log(`首闪遮挡最深时刻：${formatTime(far1.occlusion.closestTime)}`);

if (failures > 0) {
  console.error(`\n${failures} 项验收失败`);
  process.exit(1);
}
console.log('\n全部验收通过 ✅');
