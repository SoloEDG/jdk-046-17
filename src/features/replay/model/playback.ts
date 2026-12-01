import type { Voyage } from '../../../shared/document';
import { clamp } from '../../../shared/time';

export const endTime = (voyage: Voyage) => voyage.frames.at(-1)!.time;
export const startTime = (voyage: Voyage) => voyage.frames[0].time;
export const playbackTime = (voyage: Voyage, time: number) => clamp(time, startTime(voyage), endTime(voyage));
