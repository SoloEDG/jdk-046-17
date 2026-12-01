import type { Vec } from './geometry';

export type PortId = 'dawn' | 'jade' | 'ember';

export interface Contract {
  id: string;
  title: string;
  origin: PortId;
  target: PortId;
  cargoIds: readonly string[];
  duration: number;
  reward: number;
}

export interface ActiveOrder extends Contract {
  deadline: number;
}

export interface FlightPlan {
  wait: number;
  coast: number;
  correction: Vec;
  guidedBrake: boolean;
}

export interface Burn {
  time: number;
  delta: Vec;
  label: string;
}

export interface FlightFrame {
  time: number;
  position: Vec;
  velocity: Vec;
  fuel: number;
  mass: number;
}

export interface FlightEvent {
  time: number;
  kind: 'launch' | 'burn' | 'dock' | 'miss';
  label: string;
}

export type FlightResult = 'delivered' | 'late' | 'missed' | 'outOfFuel' | 'incomplete';

export interface Voyage {
  id: number;
  origin: PortId;
  order: ActiveOrder;
  frames: readonly FlightFrame[];
  events: readonly FlightEvent[];
  result: FlightResult;
  reward: number;
}

export interface Ship {
  port: PortId;
  fuel: number;
}
