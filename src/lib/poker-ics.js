// Poker night calendar file (.ics) with a 30-minute reminder. Used by the poker page's Invite panel and the home banner.
export function pokerIcs({ at, game, buyIn, place, link }) {
  const d = at instanceof Date ? at : new Date(at);
  const z = (x) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const desc = `${game}, ${buyIn} buy-in. ${link}`;
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//440 and Friends//Holdem//EN', 'BEGIN:VEVENT',
    `UID:poker-${d.getTime()}@440andfriends`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(d)}`, `DTEND:${z(new Date(d.getTime() + 3 * 36e5))}`,
    `SUMMARY:Poker night (${place || '440 Room'})`, `DESCRIPTION:${desc.replace(/[,;]/g, '\\$&')}`, `URL:${link}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Poker night in 30 minutes', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/calendar' })); a.download = 'poker-night.ics';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
