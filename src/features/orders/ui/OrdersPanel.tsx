import { ClipboardList } from 'lucide-react';
import type { ActiveOrder, Contract, FlightResult, PortId } from '../../../shared/document';
import { CONTRACTS } from '../model/contracts';
import { RESULT_LABEL } from '../model/settlement';
import { CurrentOrder, OrderCard } from './OrderCard';

interface Props {
  active: ActiveOrder | null;
  port: PortId;
  locked: boolean;
  last: FlightResult | undefined;
  onAccept: (contract: Contract) => void;
  onCancel: () => void;
}

export function OrdersPanel({ active, port, locked, last, onAccept, onCancel }: Props) {
  return <section className="panel">
    <div className="panel-head"><h2><ClipboardList size={16} /> 运输订单</h2><span className="meta">{active ? '执行中' : '可接单'}</span></div>
    <div className="panel-body orders-list">
      {active ? <CurrentOrder order={active} onCancel={locked ? undefined : onCancel} /> :
        CONTRACTS.filter(item => item.origin === port).map(item =>
          <OrderCard key={item.id} contract={item} onAccept={() => onAccept(item)} />)}
      {last && <div className="last-result">上一航程 <strong>{RESULT_LABEL[last]}</strong></div>}
    </div>
  </section>;
}
