import { useEffect, useLayoutEffect, useState } from 'react';
import { isHolidayLook, parseHolidayLooks, type HolidayLookId } from './holidayLooks';

const VISIT_KEY = 'matboss_holiday_look';

/** One look per visit: the same one until the tab closes, unless it has been switched off. */
function pickForVisit(looks: HolidayLookId[]): HolidayLookId | null {
  if (!looks.length) return null;
  try {
    const kept = window.sessionStorage.getItem(VISIT_KEY);
    if (isHolidayLook(kept) && looks.includes(kept)) return kept;
  } catch { /* storage unavailable: pick again on each load */ }
  const look = looks[Math.floor(Math.random() * looks.length)];
  try { window.sessionStorage.setItem(VISIT_KEY, look); } catch { /* same */ }
  return look;
}

/**
 * The homepage's Christmas look, or null for the normal design (also on any error).
 * ?look=<id> previews one look and ?look=off previews the normal design.
 */
export function useHolidayLook(): HolidayLookId | null {
  const [preview] = useState(() => new URLSearchParams(window.location.search).get('look'));
  const previewing = preview === 'off' || isHolidayLook(preview);
  const [look, setLook] = useState<HolidayLookId | null>(isHolidayLook(preview) ? preview : null);

  useEffect(() => {
    if (previewing) return;
    const controller = new AbortController();
    fetch('/.netlify/functions/holiday-looks', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (!controller.signal.aborted) setLook(pickForVisit(parseHolidayLooks(data?.looks) ?? [])); })
      .catch(() => { /* keep the normal design */ });
    return () => controller.abort();
  }, [previewing]);

  // src/holiday.css recolours the page from this attribute; other pages never carry it.
  useLayoutEffect(() => {
    if (!look) return;
    document.documentElement.dataset.look = look;
    return () => { delete document.documentElement.dataset.look; };
  }, [look]);

  return look;
}
