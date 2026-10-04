// Presentation mode only; all admin APIs still authenticate every request.
export function isInstalledAdmin(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
