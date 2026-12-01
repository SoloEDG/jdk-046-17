import { ArrowRight, Clock3, Radio } from 'lucide-react';
import type { ActiveOrder, Contract } from '../../../shared/document';
import { formatTime } from '../../../shared/time';
import { cargo } from '../../cargo';
import { port } from '../../orbits';

export function OrderCard({ contract, deadline, onAccept }: { contract: Contract; deadline?: number; onAccept?: () => void }) {
  return <div className={'order-card ' + (onAccept ? '' : 'active-order')}>
    <div className="order-title"><Radio size={14} /> <strong>{contract.title}</strong><span className="reward">+{contract.reward} CR</span></div>
    <div className="route"><span>{port(contract.origin).name}</span><ArrowRight size={13} /><span>{port(contract.target).name}</span></div>
    <div className="order-summary"><span>{contract.cargoIds.map(id => cargo(id).name).join(' · ')}</span></div>
    <div className="order-foot"><span><Clock3 size={13} />{deadline === undefined ? contract.duration + ' 时限' : formatTime(deadline)}</span>
      {onAccept && <button onClick={onAccept}>接单</button>}
    </div>
  </div>;
}

export function CurrentOrder({ order, onCancel }: { order: ActiveOrder; onCancel?: () => void }) {
  return <><OrderCard contract={order} deadline={order.deadline} />{onCancel && <button className="text-button" onClick={onCancel}>取消订单</button>}</>;
}
