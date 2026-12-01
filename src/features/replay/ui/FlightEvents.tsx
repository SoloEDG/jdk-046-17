import type { FlightEvent } from '../../../shared/document';
import { formatTime } from '../../../shared/time';

export function FlightEvents({ events, time, onSeek }: {
  events: readonly FlightEvent[]; time: number; onSeek: (time: number) => void;
}) {
  return <div className="event-list">
    {events.map((event, index) => {
      const selected = Math.abs(time - event.time) < .05;
      const className = ['event', event.kind === 'flash' ? 'flash-event' : '', selected ? 'selected' : '']
        .filter(Boolean).join(' ');
      return <button className={className} key={index} onClick={() => onSeek(event.time)}>
        <span>{formatTime(event.time)}</span>{event.label}
        {event.kind === 'flash' && <i className="flash-dot" aria-hidden="true" />}
      </button>;
    })}
  </div>;
}
