import {
  alpineNow,
  formatAlpineTimestamp,
  formatAlpineClockDate,
  useAlpineClock,
  minutesToHuman,
} from './alpineTime';

export const ALAMEDA_TZ = 'America/Los_Angeles';

export function alamedaNow() {
  return alpineNow();
}

export const formatAlamedaTimestamp = formatAlpineTimestamp;
export const formatAlamedaClockDate = formatAlpineClockDate;
export const useAlamedaClock = useAlpineClock;
export { minutesToHuman };
