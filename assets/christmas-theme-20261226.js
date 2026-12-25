// One-off Christmas edition, using the civil dates in Europe/Madrid (CET).
// No preferences, account records, or annual recurrence are involved.
export const CHRISTMAS_START = Date.parse('2026-12-26T00:00:00+01:00');
export const CHRISTMAS_END = Date.parse('2027-01-08T00:00:00+01:00');
export const christmasActive = (now=Date.now()) => now>=CHRISTMAS_START && now<CHRISTMAS_END;

export function installChristmasTheme(win, doc) {
  let timer;
  function refresh() {
    win.clearTimeout(timer);
    const now=Date.now();
    doc.documentElement.classList.toggle('christmas-2026',christmasActive(now));
    const next=now<CHRISTMAS_START?CHRISTMAS_START:now<CHRISTMAS_END?CHRISTMAS_END:null;
    if(next!==null) timer=win.setTimeout(refresh,Math.min(next-now,2147483647));
  }
  refresh();
  win.addEventListener('focus',refresh);
  win.addEventListener('pageshow',refresh);
  doc.addEventListener('visibilitychange',refresh);
}
if(typeof window!=='undefined'&&typeof document!=='undefined') installChristmasTheme(window,document);
