// The 440 reaction set: drawn for the site (charcoal outline, mint/gray fills),
// not stock emoji. Order here = order in the picker.
const C = '#2d2d2d', M = '#8aebc1', G = '#d9d9d6', W = '#fff';
const s = (body, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const thumb = `<rect x="2.6" y="10" width="4.4" height="10.4" rx="1.3" fill="${C}"/><path d="M7 10.6 10.7 4.2c.5-.9 1.8-1.1 2.5-.3.4.5.6 1.2.4 1.8l-1.1 3.8h5.7a2.1 2.1 0 0 1 2.1 2.4l-1.2 6.9a2.1 2.1 0 0 1-2.1 1.7H7z" stroke="${C}" stroke-width="2"/>`;
export const RX = {
  heart: { label: 'Love', svg: s(`<path d="M12 20.4s-8-4.7-8-10.4a4.4 4.4 0 0 1 8-2.6 4.4 4.4 0 0 1 8 2.6c0 5.7-8 10.4-8 10.4z" fill="${M}" stroke="${C}" stroke-width="1.8"/><path d="M7.2 8.6c.4-.9 1.1-1.4 2-1.5" fill="none" stroke="${W}" stroke-width="1.6"/>`, '1.19 2.13 21.43 21.43') },
  // the owner's own drawing (Laughing_Face.svg), set inside its box so it reads the same size as the rest
  laugh: { label: 'Ha', svg: `<svg viewBox="-5.17 -5.17 51.65 51.65" aria-hidden="true"><circle cx="20.66" cy="20.66" r="18.51" fill="${M}" stroke="#333" stroke-width="4.3"/><path d="M20.66 32.87c5.75 0 10.42-4.66 10.42-10.42H10.24c0 5.75 4.66 10.42 10.42 10.42Z" fill="#333"/><path d="M13.83 24.83h13.66" fill="none" stroke="${W}" stroke-linecap="round" stroke-width="2"/><path d="m10.76 17.34 1.89-3.22c.26-.44.83-.59 1.27-.33l3.27 1.92M30.56 17.34l-1.89-3.22c-.26-.44-.83-.59-1.27-.33l-3.27 1.92" fill="none" stroke="#333" stroke-linecap="round" stroke-width="3"/></svg>` },
  up: { label: 'Yes', svg: s(thumb.replace('/>', '/>').replace('<path ', `<path fill="${M}" `)) },
  down: { label: 'Nope', svg: s(`<g transform="rotate(180 12 12)">${thumb.replace('<path ', `<path fill="${G}" `)}</g>`) },
  fire: { label: 'Fire', svg: s(`<path d="M12 21.2c-4 0-6.6-2.8-6.6-6.3 0-3.4 2.4-5.5 3.6-7.7.4 1.6 1.1 2.6 2.1 3.2-.2-3.2 1.2-6 3.7-7.6-.4 2.8.7 4.5 2 6.1 1.2 1.5 1.9 3.1 1.9 5.2 0 4.1-2.7 7.1-6.7 7.1z" fill="${M}" stroke="${C}" stroke-width="2"/><path d="M12 21.2c-1.9 0-3.1-1.3-3.1-3.1 0-1.7 1.2-2.7 2.1-4 .4 1 1 1.5 1.6 1.8.1-1.1.5-1.9 1.2-2.4.8 1.3 1.3 2.5 1.3 3.8 0 2.2-1.3 3.9-3.1 3.9z" fill="${C}"/>`) },
  dead: { label: 'Dead', svg: s(`<path d="M12 3c-4.7 0-8.2 3.3-8.2 7.8 0 2.5 1.1 4.4 2.9 5.5v2.5c0 1 .8 1.8 1.8 1.8h7c1 0 1.8-.8 1.8-1.8v-2.5c1.8-1.1 2.9-3 2.9-5.5C20.2 6.3 16.7 3 12 3z" fill="${M}" stroke="${C}" stroke-width="2"/><circle cx="8.7" cy="11.2" r="2.1" fill="${C}"/><circle cx="15.3" cy="11.2" r="2.1" fill="${C}"/><path d="M12 13.9l-1.1 1.9h2.2z" fill="${C}"/><path d="M10.5 18.3v2M13.5 18.3v2" stroke="${C}" stroke-width="1.5"/>`) },
};
export const RX_KEYS = Object.keys(RX);
