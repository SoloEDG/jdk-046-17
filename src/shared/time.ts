export const formatTime = (tick: number) => 'T+' + tick.toFixed(1).padStart(5, '0');
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
