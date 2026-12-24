// Poker night on your calendar: a calendar file (.ics) with a 30-minute reminder, or a Google Calendar link.
// Used by the RSVP pop-up (poker-rsvp.js), the poker page's Invite panel and the home banner.
const z = (x) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const HOURS = 3;
const parts = ({ at, game, buyIn, place, link }) => {
  const d = at instanceof Date ? at : new Date(at);
  return { d, end: new Date(d.getTime() + HOURS * 36e5), title: `Poker night (${place || '440 Room'})`, desc: `${game}, ${buyIn} buy-in. ${link}` };
};
export function pokerGoogle(o) {
  const { d, end, title, desc } = parts(o);
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${z(d)}/${z(end)}`, details: desc, location: o.link });
}
export function pokerIcs(o) {
  const { d, end, title, desc } = parts(o);
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//440 and Friends//Holdem//EN', 'BEGIN:VEVENT',
    `UID:poker-${d.getTime()}@440andfriends`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(d)}`, `DTEND:${z(end)}`,
    `SUMMARY:${title}`, `DESCRIPTION:${desc.replace(/[,;]/g, '\\$&')}`, `URL:${o.link}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Poker night in 30 minutes', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/calendar' })); a.download = 'poker-night.ics';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
