import type { FlightPlan } from '../../../shared/document';
import { vec } from '../../../shared/geometry';

export const FUEL_CAPACITY = 95;
export const STEP = 2;
export const ARRIVAL_TAIL = 12;

export const INITIAL_PLAN: FlightPlan = { wait: 10, coast: 38, correction: vec(0, 0), guidedBrake: true };
