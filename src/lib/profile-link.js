// Faces and names link to that member's profile, the same way everywhere on the site:
//   pFace(key, html)  wraps a face (img/svg) in a link that takes no room of its own
//   pName(key, html)  wraps a name in a quiet link (no underline; mint tint on hover)
// A face and its name go to the same profile, so the face link is skipped by keyboard and screen
// readers (the name carries it). No link for someone without a profile page, nor to the page
// you're already on. Don't use inside buttons, other links or tap controls.
// The keys with a profile come from Base.astro (window.S4_PROFILE_KEYS).
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const keys = () => new Set((typeof window !== 'undefined' && window.S4_PROFILE_KEYS) || []);
export const profileHref = (k) => `${BASE}/profiles/${k}/`;
const linkable = (k) => !!k && keys().has(k) && !(typeof location !== 'undefined' && location.pathname.replace(/\/+$/, '').endsWith(`/profiles/${k}`));
export const pFace = (k, html) => (linkable(k) ? `<a class="s4-plf" href="${profileHref(k)}" tabindex="-1" aria-hidden="true">${html}</a>` : html);
export const pName = (k, html) => (linkable(k) ? `<a class="s4-pln" href="${profileHref(k)}">${html}</a>` : html);
