import type { ActiveOrder, Contract, FlightResult } from '../../../shared/document';

export function acceptOrder(contract: Contract, time: number): ActiveOrder {
  return { ...contract, deadline: time + contract.duration };
}

export function settleDock(order: ActiveOrder, ids: readonly string[], time: number) {
  const result: FlightResult = time > order.deadline ? 'late'
    : order.cargoIds.every(id => ids.includes(id)) ? 'delivered' : 'incomplete';
  return { result, reward: result === 'delivered' ? order.reward : 0 };
}

export const RESULT_LABEL: Record<FlightResult, string> = {
  delivered: '已签收', late: '逾期到港', missed: '错过交会', outOfFuel: '燃料不足', incomplete: '货件不齐',
};
