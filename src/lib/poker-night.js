// Is a scheduled poker night still worth showing? (owner, Dec 2026: it stayed up for 3 hours, over the game everyone was already in.)
// Up until it starts, then 15 minutes more while the table is empty; gone the moment someone sits down.
export const nightUp = (at, seated, now = Date.now()) => { const t = +new Date(at); return !!at && (now < t || (!seated && now < t + 15 * 6e4)); };
