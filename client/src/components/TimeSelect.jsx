import { useEffect } from 'react';
import { TIME_SLOTS } from '../data/site.js';
import { useSlotAvailability } from './booking.js';

/** Time dropdown for staff screens: booked times are shown but cannot be picked. */
export default function TimeSelect({ date, value, onChange, excludeId, ...rest }) {
  const slots = useSlotAvailability(date, excludeId);
  const taken = (t) => slots.booked.includes(t);
  // If the chosen time is taken on the new date, move to the first free one.
  useEffect(() => {
    if (value && taken(value)) {
      const free = TIME_SLOTS.find((t) => !taken(t));
      if (free) onChange(free);
    }
  }, [slots.booked]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <select {...rest} value={value} onChange={(e) => onChange(e.target.value)}>
      {TIME_SLOTS.map((t) => <option key={t} value={t} disabled={taken(t)}>{t}{taken(t) ? ' (booked)' : ''}</option>)}
    </select>
  );
}
