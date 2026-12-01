import type { FlightEvent } from '../../../shared/document';
import { formatTime } from '../../../shared/time';

export function FlightEvents({ events, time, onSeek }: {
  events: readonly FlightEvent[]; time: number; onSeek: (time: number) => void;
}) {
  return <div className="event-list">
    {events.map((event, index) => <button className={Math.abs(time - event.time) < .05 ? 'event selected' : 'event'}
      key={index} onClick={() => onSeek(event.time)}><span>{formatTime(event.time)}</span>{event.label}</button>)}
  </div>;
}
