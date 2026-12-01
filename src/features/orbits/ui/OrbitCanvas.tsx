import { useEffect, useRef } from 'react';
import type { FlightFrame, PortId } from '../../../shared/document';
import { FIELD_HEIGHT, FIELD_WIDTH, stars } from '../lib/field';
import { portState } from '../lib/ephemeris';
import { PORTS } from '../model/ports';
import { computeLightCamera, type LightCanvasState } from '../../light/lib/camera';
import { drawLightOverlay } from '../../light/lib/drawOverlay';

interface Props {
  time: number;
  target: PortId | null;
  ship: FlightFrame;
  trail: readonly FlightFrame[];
  forecast: boolean;
  light?: LightCanvasState;
}

export function OrbitCanvas({ time, target, ship, trail, forecast, light }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current!;
    const ctx = node.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.fillStyle = '#0b1317';
    ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
    for (const star of stars) {
      ctx.fillStyle = 'rgba(183,210,220,' + star.alpha + ')';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }

    const camera = light ? computeLightCamera(light) : { centerX: 0, centerY: 0, zoom: 1 };
    ctx.save();
    ctx.translate(FIELD_WIDTH / 2, FIELD_HEIGHT / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.centerX, -camera.centerY);

    ctx.strokeStyle = '#203039';
    ctx.setLineDash([3, 6]);
    for (const item of PORTS) {
      ctx.beginPath();
      ctx.arc(0, 0, item.radius, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = '#e8be78';
    ctx.shadowColor = '#e8be78';
    ctx.shadowBlur = 23;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, 2 * Math.PI);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (trail.length > 1) {
      ctx.strokeStyle = forecast ? '#94e0b8' : '#6dbad6';
      ctx.lineWidth = 1.5 / camera.zoom;
      ctx.setLineDash(forecast ? [5 / camera.zoom, 6 / camera.zoom] : []);
      ctx.beginPath();
      for (const [index, point] of trail.entries()) {
        if (index === 0) ctx.moveTo(point.position.x, point.position.y);
        else ctx.lineTo(point.position.x, point.position.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 1 / camera.zoom;
    }

    for (const item of PORTS) {
      const { position: { x, y } } = portState(item.id, time);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = item.color;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, 2 * Math.PI);
      ctx.fill();
      if (target === item.id) {
        ctx.beginPath();
        ctx.arc(x, y, item.captureRadius + 6, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.font = `600 ${12 / camera.zoom}px system-ui`;
      ctx.fillText(item.name, x + 12 / camera.zoom, y - 10 / camera.zoom);
    }

    if (light) drawLightOverlay(ctx, light, time, camera);

    ctx.save();
    ctx.translate(ship.position.x, ship.position.y);
    ctx.rotate(Math.atan2(ship.velocity.y, ship.velocity.x));
    const shipScale = 1 / camera.zoom;
    ctx.scale(shipScale, shipScale);
    ctx.fillStyle = '#fff3d8';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, 5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }, [time, target, ship, trail, forecast, light]);
  return <canvas ref={canvas} width={FIELD_WIDTH * 2} height={FIELD_HEIGHT * 2} role="img"
    aria-label={light ? '带有限光速与遮挡扫查的星图、飞船航迹和光讯路径' : '实时星图和飞船航迹'} />;
}
