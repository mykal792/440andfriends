// Script fonts a member can type his name in instead of drawing a signature (Constitution page).
// Files in public/fonts/signatures/ (free fonts from Google Fonts, licenses in LICENSES.txt there).
// key is what the database stores (constitution_signatures.font; migration 027 lists the keys).
// size = how big the font draws next to the others, so every choice looks about the same size.
export const SIGN_FONTS = [
  { key: 'delafield', name: 'Mrs Saint Delafield', file: 'MrsSaintDelafield-Regular.woff2', size: 1.25 },
  { key: 'greatvibes', name: 'Great Vibes', file: 'GreatVibes-Regular.woff2', size: 1 },
  { key: 'allura', name: 'Allura', file: 'Allura-Regular.woff2', size: 1.05 },
  { key: 'homemade', name: 'Homemade Apple', file: 'HomemadeApple-Regular.woff2', size: 0.72 },
];
export const signFamily = (key) => `'Sig ${key}'`;
