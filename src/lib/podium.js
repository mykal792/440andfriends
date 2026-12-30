// The Podium (src/pages/podium.astro). A member with questions waiting sees one side, the commish two:
//   What he sees = the player's whole job: hear a question, answer it, redo it or go on, watch it back, submit.
//                  For the commish it's a preview with no Submit.
//   Setup        = the commish's: who's up, each reporter's name + voice, per question who asks, how he opens and our guy's face,
//                  then Send it (sendInvite(): the reporters' voices are recorded once and saved with the questions, so the
//                  member never needs ElevenLabs), the text to send him and the link (/podium/?up).
//                  On top, Claude's picks for the week (press_plans, migration 085): tap one and Setup fills in, all of it changeable.
// Submit posts it for the league (send(): one MP3 in the 'uploads' bucket + press_submit(), migrations 075 + 083), and the
// Press Room (press-room.js) plays it. The questions' words go to ElevenLabs through the Edge Function press-voice (commish only).
// Voices already bought and answers already given are kept on this device (Cache Storage), so a reload picks up where he left off.
// The commish opens /podium/?up to answer his own.
import { recordWraps } from './press-closer.js';
import { pressEvent } from './press-event.js';
import { stage } from './press-stage.js';
import { lipSync } from './lipsync.js';
import { brows, hear as listen } from './press-mood.js';
import { REST } from './press-mouths.js';
import { RATE, decode, level, peakOf } from './press-sound.js';
import { player } from './press-player.js';
import { recorder } from './press-recorder.js';
import { currentMember, sb } from './supabase.js';
import { dueWords, late, nextThursday } from './press-due.js';
import { mp3, pack } from './press-tape.js';
import { PRESS } from '../data/league.js';
import { DATA_URL } from '../data/pages.js';

let sendNote = ''; // what the Send box says after a tap (sent, a question is empty, ...); gone with the next change
const $ = (id) => document.getElementById(id), root = $('pr');
const BASE = root.dataset.base, MEN = JSON.parse(root.dataset.men), nameOf = (k) => MEN.find((m) => m.key === k)?.name || k;
let ME = null, INVITE = null; // INVITE = the questions this member was sent; null = the commish's own two sides
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------- what the commish set up (this device) ----------
const fresh = () => PRESS.sample.map((q) => ({ ...q }));
// plan = the set of Claude's this came from ('<plan id>.<version>'), pick = whose questions they are, mine = what he changed on the others
const S = { who: {}, set: PRESS.set, topic: PRESS.topic, him: '', due: nextThursday(), qs: fresh(), plan: '', pick: '', mine: {} };
try { const was = JSON.parse(localStorage.getItem('pr-setup') || 'null'); if (was?.set === PRESS.set) Object.assign(S, was); else if (was?.who) S.who = was.who; } catch {}
if (S.due && late(S.due)) S.due = nextThursday();
const keep = () => { sendNote = ''; try { localStorage.setItem('pr-setup', JSON.stringify(S)); } catch {} };
// a sent question carries its reporter whole ({ name, from, mic }); in Setup it's an id
const reporter = (id) => { if (id?.name) return id; const r = PRESS.reporters.find((p) => p.id === id) || PRESS.reporters[0]; return { ...r, voice: '', ...S.who[r.id] }; };

// what the voice says: how this reporter opens, then the question (only the question is written on the screen)
const lines = (q) => {
  const r = reporter(q.by), fill = { him: nameOf(S.him), me: r.name, first: r.name.split(' ')[0], from: r.aloud || r.from };
  return aloud(`${(PRESS.intros[q.intro]?.say || '').replace(/\{(\w+)\}/g, (_, k) => fill[k])} ${q.text}`.trim());
};
// names the voices get wrong are spelled the way they sound, for the voices only: PRESS.sounds, or what the commish typed in Setup
// (S.who.sounds, kept on the site with the voices). A double letter typed once still counts (Scarpiti).
const soundOf = (k) => S.who.sounds?.[k] || PRESS.sounds[k] || nameOf(k);
const aloud = (t) => MEN.reduce((s, m) => (soundOf(m.key) === m.name ? s : s.replace(new RegExp(`\\b${m.name.replace(/([a-z])\1/gi, '$1$1?')}\\b`, 'gi'), () => soundOf(m.key))), t);
const voiced = (n) => (INVITE ? fetched(S.qs[n].say) : speak(reporter(S.qs[n].by).voice, lines(S.qs[n])));
const looks = (n) => ({ good: REST.smile, bad: REST.frown })[S.qs[n]?.mood] || REST.straight;

// ---------- kept on this device ----------
const box = async () => { try { return await caches.open('press-lab'); } catch { return null; } };
const at = (kind, ...k) => `/press-lab-kept/${kind}/${k.map(encodeURIComponent).join('/')}`;
const got = async (key) => { try { return await (await (await box())?.match(key))?.arrayBuffer(); } catch { return null; } };
const put = async (key, body) => { try { await (await box())?.put(key, new Response(body)); } catch {} };
const drop = async (key) => { try { await (await box())?.delete(key); } catch {} };

// ---------- the reporters' voices ----------
async function ask(body) {
  const { data, error } = await sb.functions.invoke('press-voice', { body });
  if (!error) return data;
  const said = await error.context?.json?.().catch(() => null);
  throw new Error(said?.error || 'The reporters’ voices aren’t connected yet.');
}
async function sayBytes(voice, text) {
  if (!voice) throw new Error('No voice for this reporter yet.');
  const key = at('voice', voice, text); let bytes = await got(key);
  if (!bytes) { bytes = await (await ask({ action: 'say', text, voice })).arrayBuffer(); await put(key, bytes.slice(0)); }
  return bytes;
}
// a sent question's voice, already recorded
function fetched(url) {
  if (!spoken.has(url)) {
    const go = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then(decode).then(level).catch(() => { throw new Error('The reporter’s voice didn’t load.'); });
    go.catch(() => spoken.delete(url)); spoken.set(url, go);
  }
  return spoken.get(url);
}
const spoken = new Map(); // voice|text -> promise of samples, so a question is never asked for twice at once
function speak(voice, text) {
  const id = `${voice}|${text}`;
  if (!spoken.has(id)) {
    const go = sayBytes(voice, text).then((bytes) => decode(bytes.slice(0))).then(level);
    go.catch(() => spoken.delete(id)); spoken.set(id, go);
  }
  return spoken.get(id);
}
let list = [];
const ready = { voices: Promise.resolve() };
// the reporters' voices + names are kept on the site (league_settings 'press-voices', { id: { voice, name, label } }), so every
// device and every new press conference starts from them. SAVED = what's there; null = couldn't be read.
let SAVED = null;
async function loadWho() {
  const { data, error } = await sb.from('league_settings').select('value').eq('key', 'press-voices').maybeSingle();
  SAVED = error ? null : data?.value || {}; if (SAVED) Object.assign(S.who, SAVED);
}
async function saveWho(ids, sounds) {
  const now = sounds ? { sounds } : Object.fromEntries(ids.map((id) => { const { voice, name } = reporter(id); return [id, { voice, name, label: list.find((v) => v.id === voice)?.name || '' }]; }));
  const { data, error } = await sb.from('league_settings').select('value').eq('key', 'press-voices').maybeSingle(); // the newest, in case another device changed one
  const val = { ...data?.value, ...now }, bad = error || (await sb.rpc('set_league_setting', { k: 'press-voices', val })).error;
  if (!bad) { SAVED = val; Object.assign(S.who, now); keep(); }
  if (sounds) return !bad;
  drawKept(bad ? 'That didn’t save. Try again.' : 'Saved. Every new press conference starts with these.');
}
function drawKept(words = '') {
  const loose = SAVED && list.length && PRESS.reporters.some((r) => !SAVED[r.id]?.voice);
  $('prKept').hidden = !words && !loose;
  $('prKept').innerHTML = `${words ? `<span role="status">${words}</span> ` : ''}${loose ? `${words ? '' : 'These voices are only on this device so far.'}<button class="pr-btn mint pr-d" data-keep>Keep them for good</button>` : ''}`;
}
async function getVoices() {
  await loadWho();
  list = (await ask({ action: 'voices' })).voices || [];
  if (!list.length) throw new Error('No voices in your ElevenLabs account yet.');
  // a reporter with no voice (or one he deleted) gets the first voice nobody else has
  const has = (id) => list.some((v) => v.id === id), used = new Set(PRESS.reporters.map((r) => S.who[r.id]?.voice).filter(has));
  PRESS.reporters.forEach((r, i) => {
    if (has(S.who[r.id]?.voice)) return;
    const free = list.filter((o) => !used.has(o.id)), v = free.find((o) => o.about?.split(', ')[0] === r.voice) || free[0] || list[i % list.length]; used.add(v.id);
    S.who[r.id] = { ...S.who[r.id], voice: v.id };
  });
}

// ---------- what he sees ----------
let i = 0, step = 'intro', ans = [], asked = [], replays = false, note = '';
const mic = $('prMic'), left = $('prLeft'), right = $('prRight'), say = $('prSay'), pos = $('prPos');
const micFor = (id) => root.querySelectorAll('.pr-mk').forEach((g) => g.classList.toggle('on', g.dataset.mic === id));
const tag = (r) => { $('prTag').hidden = !r; if (r) { $('prTag').firstElementChild.textContent = r.name; $('prTag').lastElementChild.textContent = r.from; } micFor(r?.mic); };

let film = null, onStage = '';
const cues = {
  part: (p) => { tag(p?.kind === 'q' ? reporter(S.qs[p.i].by) : null); if (step === 'review') mark(p?.i ?? -1); },
  tick: (t, dur) => { if (step !== 'review') return; pos.value = Math.round(1000 * t / dur); pos.style.setProperty('--at', `${100 * t / dur}%`); $('prTime').textContent = `${clock(t)} / ${clock(dur)}`; },
  state: (on) => { if (step === 'took' || step === 'review') face(on ? 'pause' : 'play'); },
  end: () => { quiet(); if (step === 'ask') go('yours'); },
};
// puts a member's avatar at the table
async function seat(who) {
  if (onStage === who) return;
  const r = await fetch(`${BASE}/press-stage/${who}/`), art = r.ok ? await r.text() : '';
  film?.stop(); $('prScene').innerHTML = art; const svg = $('prScene').querySelector('svg'); if (!svg) throw new Error('no face');
  film = player(stage(svg), cues); onStage = who;
}
const face = (k) => { mic.dataset.k = k; mic.setAttribute('aria-label', { mic: 'Record your answer', stop: 'Stop recording', play: 'Play', pause: 'Pause' }[k]); };
const mark = (n) => root.querySelectorAll('#prList li').forEach((li, k) => li.classList.toggle('now', k === n));
const pill = (b, words, fn) => { b.hidden = !words; b.textContent = words || ''; b.onclick = fn || null; };
const start = () => film.play().catch(() => { if (step === 'ask') { asked[i] = null; go('yours'); say.textContent = 'Tap “Hear it” for the question, then the mic.'; } });

// every screen he can be on, in one place
function go(to) {
  step = to; const n = S.qs.length, last = i === n - 1, r = reporter(S.qs[i]?.by);
  root.dataset.step = to; if (!$('prSetup').hidden || to === 'intro' || to === 'sent') film.rest(REST.straight); else if (to !== 'review') film.rest(looks(i));
  $('prIntro').hidden = to !== 'intro'; $('prAsk').hidden = !['ask', 'yours', 'live', 'work', 'took'].includes(to); $('prEnd').hidden = to !== 'review' && to !== 'send'; $('prOut').hidden = to !== 'sent';
  $('prCtl').hidden = to === 'intro' || to === 'sent'; $('prSeek').hidden = to !== 'review'; $('prRec').hidden = to !== 'live';
  if ($('prSteps').children.length !== n) $('prSteps').innerHTML = '<i></i>'.repeat(n);
  root.querySelectorAll('#prSteps i').forEach((d, k) => { d.className = ans[k] ? 'did' : ''; d.classList.toggle('at', k === i); });
  if (!$('prAsk').hidden) { $('prNo').textContent = `Question ${i + 1} of ${n}`; $('prWho').textContent = r.name; $('prFrom').textContent = r.from; $('prText').textContent = S.qs[i].text; }
  mic.disabled = to === 'work' || to === 'send' || to === 'ask' && !asked[i]; mic.classList.toggle('call', to === 'yours');
  if (to === 'ask') { face('mic'); pill(left); pill(right); say.textContent = asked[i] ? 'Listen…' : `${r.name} is standing up…`; }
  if (to === 'yours') { face('mic'); pill(left, asked[i] ? 'Hear it' : '', hear); pill(right); say.textContent = note || 'Your turn. Tap the mic and answer.'; note = ''; }
  if (to === 'live') { face('stop'); pill(left); pill(right); say.textContent = 'You’re live. Tap when you’re done.'; }
  if (to === 'work') { face('play'); pill(left); pill(right); say.textContent = 'One second…'; }
  if (to === 'took') { face('play'); pill(left, 'Redo', () => { film.stop(); go('yours'); }); pill(right, replays || last ? 'Finish' : 'Next', next); say.textContent = 'That’s how it’ll look. Happy with it?'; }
  if (to === 'review') { face('play'); pill(left); pill(right, INVITE && film.clip && 'Submit', send); say.textContent = note || (!film.clip ? 'Putting it together…' : INVITE ? 'Watch it back, then submit. It goes up for the whole league.' : 'Just a preview. He gets a Submit button here.'); note = ''; }
  if (to === 'send') { face('play'); pill(left); pill(right); say.textContent = 'Sending…'; }
}
const see = () => { if (scrollY > 0) scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
// a team song, the radio or the podcast steps aside
const hush = () => { try { const s = window.S4Song.state(); if (s.playing) window.S4Song.toggle(s.who); } catch {} };

async function question() {
  const n = i; film.wake(); asked[n] = null; go('ask');
  try { await ready.voices; const x = await voiced(n); if (step !== 'ask' || i !== n) return; asked[n] = x; }
  catch (e) { if (step === 'ask' && i === n) { note = `${e.message} Read it, then tap the mic.`; go('yours'); } return; }
  go('ask'); film.show([{ kind: 'q', i: n, x: asked[n] }]); start();
  // the next reporter clears his throat while this one talks
  if (S.qs[n + 1]) voiced(n + 1).catch(() => {});
}
function hear() { hush(); go('ask'); film.show([{ kind: 'q', i, x: asked[i] }]); start(); }
function next() {
  film.stop();
  const k = S.qs.findIndex((_, n) => !ans[n]);
  if (k < 0) { review(); return; }
  i = k; question(); see();
}
async function review() {
  replays = true; film.stop(); go('review');
  const parts = [];
  for (let n = 0; n < S.qs.length; n++) {
    const x = asked[n] || await voiced(n).catch(() => null);
    if (x) { asked[n] = x; parts.push({ kind: 'q', i: n, x, rest: looks(n) }); } parts.push(answer(n));
  }
  if (step !== 'review') return;
  $('prList').innerHTML = S.qs.map((q, n) => `<li><span class="pr-d">${n + 1}</span><p><b>${esc(reporter(q.by).name)}</b>${esc(q.text)}</p><button class="pr-lnk" data-redo="${n}">Redo</button></li>`).join('');
  film.show(parts, .7);
  if (parts.length < 2 * S.qs.length) note = 'A reporter’s voice didn’t load, so his question will only show as words.';
  go('review'); see();
}
// up it goes: the sound first, then the row that makes it show in the Press Room and rings the bells
async function send() {
  const { clip } = film; film.pause(); go('send');
  try {
    const me = INVITE.member_key, song = await mp3(clip.blob, RATE, (k) => { say.textContent = `Sending… ${Math.round(k * 90)}%`; });
    const path = `${me}/press/${crypto.randomUUID()}.mp3`, up = await sb.storage.from('uploads').upload(path, song, { contentType: 'audio/mpeg', cacheControl: '31536000' });
    if (up.error) throw up.error;
    const { data, error } = await sb.rpc('press_submit', { it: INVITE.id, audio: sb.storage.from('uploads').getPublicUrl(path).data.publicUrl, secs: clip.dur,
      tape: pack(clip, (p) => { const { by: { name, from, mic: m }, text } = S.qs[p.i]; return { by: { name, from, mic: m }, text }; }) });
    if (error) { sb.storage.from('uploads').remove([path]); throw error; }
    $('prSee').href = `${BASE}/press-room/#p-${data}`;
  } catch (e) { console.error('press', e); note = /closed/.test(e.message) ? 'The commissioner called this one off, so it can’t be sent.' : 'It didn’t send. Your answers are safe. Check your connection and tap Submit again.'; go('review'); return; }
  await forget(); film.stop(); go('sent'); see();
}
$('prList').onclick = (e) => { const b = e.target.closest('[data-redo]'); if (!b) return; film.stop(); i = +b.dataset.redo; question(); see(); };
// his answers off this device
async function forget() { await Promise.all(S.qs.map((q, n) => drop(at('take', n, q.text)))); ans = []; asked = []; i = 0; replays = false; }
async function again() { film.stop(); await forget(); intro(); }
$('prClear').onclick = again;
pos.oninput = () => film.seek(pos.value / 1000);

const rec = recorder(PRESS.maxS, {
  tick: (s) => { const l = Math.ceil(PRESS.maxS - s); $('prRecT').textContent = clock(l); $('prRec').classList.toggle('low', l <= 10); },
  loud: (l) => { $('prRing').style.transform = l ? `scale(${(1 + l * .32).toFixed(3)})` : ''; },
  fail: (words) => { note = words; go('yours'); },
  done: async (blob) => {
    const n = i; go('work');
    try { ans[n] = await take(await blob.arrayBuffer()); put(at('take', n, S.qs[n].text), blob); }
    catch (e) { note = e.quiet ? 'I didn’t hear anything. Tap the mic and try again.' : 'That recording didn’t work. Tap the mic and try again.'; go('yours'); return; }
    go('took'); film.show([answer(n)]); film.play().catch(() => {});
  },
});
// his answer, ready to play: the brows are worked out against every answer so far
const answer = (n) => ({ kind: 'a', i: n, rest: looks(n), ...ans[n], brow: brows(ans[n].voice, ans.filter(Boolean).map((a) => a.voice), S.qs[n].mood) });
// a recording -> samples + mouths + how he said it
async function take(bytes) {
  const x = await decode(bytes);
  if (x.length < .4 * RATE || peakOf(x) < .004) throw Object.assign(new Error('quiet'), { quiet: true });
  const a = { x: level(x), ...lipSync(x, RATE), voice: listen(x, RATE) }, open = (m) => m !== 1;
  // his first and last open mouths: outside them he wears the resting face
  a.from = Math.max(0, a.shapes.findIndex(open) - 12); a.to = Math.min(a.shapes.length - 1, a.shapes.findLastIndex(open) + 15);
  return a;
}
mic.onclick = async () => {
  if (rec.live) { rec.stop(); return; }
  if (step === 'took' || step === 'review') { if (film.paused) { hush(); film.play().catch(() => {}); } else film.pause(); return; }
  if (step !== 'yours' && step !== 'ask') return;
  film.stop(); hush(); mic.disabled = true;
  if (await rec.start()) go('live'); else mic.disabled = false;
};
const count = (n) => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][n] ?? String(n);
function intro() {
  const n = S.qs.findIndex((_, k) => !ans[k]), some = ans.some(Boolean);
  $('prGo').textContent = !some ? 'Start' : n < 0 ? 'Watch it back' : `Pick up at question ${n + 1}`; $('prFresh').hidden = !some;
  const c = S.qs.length, r = new Set(S.qs.map((q) => reporter(q.by).name)).size, due = INVITE ? INVITE.due : S.due;
  $('prJob').textContent = `${c === 1 ? 'One question' : `${count(c)} questions`} from ${r === 1 ? 'one reporter' : `${count(r).toLowerCase()} reporters`}. Answer out loud, up to ${$('prJob').dataset.max} seconds each. You can redo any answer.${due ? ` Due by ${dueWords(due)}.` : ''}`;
  i = Math.max(0, n); go('intro');
}
$('prGo').onclick = () => { hush(); next(); }; $('prFresh').onclick = again;

// ---------- setup ----------
const seg = root.querySelector('.pr-seg'), slide = () => { const b = seg.querySelector('.on'), t = seg.firstElementChild; t.style.left = b.offsetLeft + 'px'; t.style.width = b.offsetWidth + 'px'; };
seg.onclick = (e) => {
  const b = e.target.closest('[data-side]'); if (!b || b.classList.contains('on')) return;
  if (rec.live) { rec.stop(); return; }
  seg.querySelectorAll('[data-side]').forEach((o) => { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b); }); slide();
  const set = b.dataset.side === 'setup'; quiet(); film?.stop(); $('prSetup').hidden = !set; $('prPlayer').hidden = set;
  if (!set) restore(); else drawSend();
};
new ResizeObserver(slide).observe(seg);
// one Hear button at a time: tap = the reporter says it, tap again = stop
let heard = null;
function quiet() { if (!heard) return; const b = heard; heard = null; b.textContent = 'Hear'; film.stop(); }
async function hearIt(b, n, sound, tell2) {
  const same = heard === b; quiet(); tell2(''); if (same) return;
  hush(); heard = b; b.textContent = '…'; film.wake();
  try { const x = await sound(); if (heard !== b) return; film.show([{ kind: 'q', i: n, x }]); b.textContent = 'Stop'; await film.play(); }
  catch (e) { if (heard === b) { quiet(); tell2(e.message); } }
}
function drawSetup() {
  quiet();
  $('prReps').innerHTML = PRESS.reporters.map((p) => { const r = reporter(p.id); return `<div class="pr-rep" data-id="${p.id}">
    <label><span>${esc(p.kind)}</span><input data-f="name" value="${esc(r.name)}" maxlength="30" aria-label="${esc(p.kind)}: name" /></label>
    <span class="pr-pick"><select data-f="voice" aria-label="${esc(r.name)}: voice"${list.length ? '' : ' disabled'}>${list.length ? list.map((v) => `<option value="${esc(v.id)}"${v.id === r.voice ? ' selected' : ''}>${esc(v.about ? `${v.name} (${v.about})` : v.name)}</option>`).join('') : '<option>No voice yet</option>'}</select></span>
    <button class="pr-btn pr-d" data-hear${list.length ? '' : ' disabled'}>Hear</button></div>`; }).join('');
  $('prHim').innerHTML = MEN.map((m) => `<option value="${m.key}"${m.key === S.him ? ' selected' : ''}${m.face || pickOf(m.key) ? '' : ' disabled'}>${esc(m.name)}${m.face ? '' : ' (no face yet)'}</option>`).join('');
  $('prDue').value = S.due; $('prEvent').value = group(); $('prTopic').value = S.topic; $('prTopicL').textContent = `What it’s about (shows as “${nameOf(S.him)} on ${S.topic}”)`;
  $('prSoundL').textContent = `How the voices say ${nameOf(S.him)}`; $('prSound').value = soundOf(S.him); $('prSoundGo').disabled = !list.length;
  const pick = (f, label, now, opts) => `<label><span>${label}</span><span class="pr-pick"><select data-f="${f}">${opts.map(([v, t]) => `<option value="${v}"${v === now ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></span></label>`;
  $('prQs').innerHTML = S.qs.map((q, n) => `<div class="pr-qrow" data-n="${n}"><textarea class="pr-q" rows="2" maxlength="320" aria-label="Question ${n + 1}" placeholder="Write a question">${esc(q.text)}</textarea>
    ${pick('by', 'Who asks', q.by, PRESS.reporters.map((p) => [p.id, reporter(p.id).name]))}${pick('intro', 'How they open', q.intro, Object.entries(PRESS.intros).map(([k, v]) => [k, v.label]))}${pick('mood', 'His face', q.mood, Object.entries(PRESS.moods))}
    <button class="pr-btn pr-d" data-say aria-label="Hear question ${n + 1}"${list.length ? '' : ' disabled'}>Hear</button>
    ${S.qs.length > 1 ? `<button class="pr-lnk pr-x" data-cut="${n}" aria-label="Remove question ${n + 1}">Remove</button>` : ''}<p class="pr-note" role="status" hidden></p></div>`).join('');
  $('prAdd').hidden = S.qs.length >= MOST; drawSend();
}
const MOST = 8;
const err = (t) => { $('prVNote').textContent = t; $('prVNote').hidden = !t; };
$('prReps').onchange = (e) => {
  const id = e.target.closest('.pr-rep')?.dataset.id, f = e.target.dataset.f; if (!f) return;
  const v = e.target.value.trim(); S.who[id] = { ...S.who[id], [f]: v || PRESS.reporters.find((p) => p.id === id)[f] }; keep(); asked = []; if (f === 'name') drawSetup(); else drawSend();
  if (list.length) saveWho([id]);
};
$('prKept').onclick = (e) => { if (e.target.dataset?.keep === undefined) return; e.target.disabled = true; saveWho(PRESS.reporters.map((r) => r.id)); };
$('prReps').onclick = (e) => {
  const b = e.target.closest('[data-hear]'); if (!b) return;
  const id = b.closest('.pr-rep').dataset.id, r = reporter(id), n = S.qs.findIndex((q) => q.by === id);
  if (n < 0) { err(`${r.name} has no question to read.`); return; }
  hearIt(b, n, () => voiced(n), err);
};
$('prQs').onchange = (e) => { const q = S.qs[+e.target.closest('.pr-qrow').dataset.n], f = e.target.dataset.f; if (f) q[f] = e.target.value; else { q.text = e.target.value.replace(/\s+/g, ' ').trim(); } keep(); asked = []; drawSend(); };
$('prQs').onclick = (e) => {
  const row = e.target.closest('.pr-qrow'), n = +row?.dataset.n, go = e.target.closest('[data-say]');
  if (go) { // exactly what he'll hear, names and all; Send it uses this same recording
    const box = row.querySelector('.pr-q'), p = row.querySelector('.pr-note'), no = (t) => { p.textContent = t; p.hidden = !t; };
    if (box.value.replace(/\s+/g, ' ').trim() !== S.qs[n].text) box.dispatchEvent(new Event('change', { bubbles: true })); // a phone keeps the box open on a tap
    if (S.qs[n].text) hearIt(go, n, () => voiced(n), no); else no('Write the question first.');
    return;
  }
  if (e.target.closest('[data-cut]')) { S.qs.splice(n, 1); keep(); asked = []; drawSetup(); }
};
$('prAdd').onclick = () => { S.qs.push({ by: PRESS.reporters.find((r) => r.id !== S.qs.at(-1)?.by).id, intro: 'short', mood: 'flat', text: '' }); keep(); asked = []; drawSetup(); $('prQs').querySelector('.pr-qrow:last-child .pr-q').focus(); };
$('prTopic').onchange = (e) => { S.topic = e.target.value.replace(/\s+/g, ' ').trim() || PRESS.topic; keep(); drawSetup(); };
$('prSound').onchange = async (e) => {
  const v = e.target.value.replace(/\s+/g, ' ').trim(), all = { ...S.who.sounds }; if (v) all[S.him] = v; else delete all[S.him]; // empty = the usual way
  S.who.sounds = all; keep(); asked = []; drawSetup();
  soundNote(await saveWho([], all) ? 'Saved.' : 'That didn’t save. Try again.');
};
const soundNote = (t) => { $('prSNote').textContent = t; $('prSNote').hidden = !t; };
$('prSoundGo').onclick = (e) => {
  const r = reporter(S.qs[0].by); hearIt(e.currentTarget, 0, () => speak(r.voice, aloud(`${nameOf(S.him)}, ${r.name} here.`)), soundNote);
};
$('prEvent').onchange = (e) => { S.ev = [usual(), e.target.value.replace(/\s+/g, ' ').trim() || usual()]; keep(); drawSetup(); };
$('prDue').onchange = (e) => { S.due = e.target.value; keep(); drawSend(); };
$('prHim').onchange = (e) => (pickOf(e.target.value) ? usePick(e.target.value) : pickHim(e.target.value));
const faced = (k) => !!MEN.find((m) => m.key === k)?.face;
async function pickHim(k) { S.him = k; keep(); soundNote(''); asked = []; drawSetup(); drawPlan(); if (faced(k)) await seat(k).catch(() => {}); }
$('prReset').onclick = () => { S.qs = fresh(); S.pick = ''; keep(); asked = []; drawSetup(); drawPlan(); };

// ---------- Claude's picks (press_plans) ----------
let PLAN = null, planNote = '';
// the group it goes in: the week the questions are about (all playoff weeks = one group), or what he typed, until the week changes
const usual = () => { const [year, week, regular] = JSON.parse(root.dataset.now); return PLAN ? pressEvent(PLAN.season, PLAN.week, regular) : pressEvent(year, week, regular); };
const group = () => (S.ev?.[0] === usual() ? S.ev[1] : usual());
const tagOf = (p) => `${p.id}.${p.version}`, pickOf = (k) => PLAN?.picks.find((p) => p.key === k), gone = (k) => !!PLAN?.sent.some((x) => x.to === k); // gone = he has his questions
const names = (ks) => ks.map(nameOf).join(' and ');
async function loadPlan() {
  const { data } = await sb.from('press_plans').select('id, season, week, picks, reply, status, notes, version, read_at, pair, sent').gt('updated_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('id', { ascending: false }).limit(1);
  PLAN = data?.[0] || null; if (!PLAN) return;
  if (!PLAN.read_at) sb.from('press_plans').update({ read_at: new Date().toISOString() }).eq('id', PLAN.id).then(() => {});
  if (PLAN.status === 'review' && S.plan !== tagOf(PLAN)) { S.plan = tagOf(PLAN); S.mine = {}; S.pick = ''; S.due = nextThursday(); load(PLAN.picks.find((p) => faced(p.key) && !gone(p.key)) || PLAN.picks[0]); keep(); }
}
function load(p) {
  if (S.pick) S.mine[S.pick] = { topic: S.topic, qs: S.qs };
  const { topic, questions } = p, was = S.mine[p.key];
  Object.assign(S, { him: p.key, pick: p.key, topic: was?.topic || topic, qs: was?.qs || questions.map((q) => ({ by: PRESS.reporters.some((r) => r.id === q.by) ? q.by : PRESS.reporters[0].id, intro: PRESS.intros[q.intro] ? q.intro : 'short', mood: PRESS.moods[q.mood] ? q.mood : 'flat', text: q.text })) });
}
function usePick(k) { S.plan = tagOf(PLAN); load(pickOf(k)); pickHim(k); }
function drawPlan() {
  const box = $('prPlan'), p = PLAN; box.hidden = !p; if (!p) return;
  const him = esc(nameOf(S.him)), other = S.pick && S.pick !== S.him, words = box.querySelector('textarea')?.value || '', open = box.querySelector('details')?.open;
  const did = p.sent.map((x) => x.to), more = did.length === 1 && p.status !== 'changes';
  box.innerHTML = `<h2 class="pr-d">Claude’s picks</h2>
    ${p.pair && !did.length ? `<p>Two this week: ${esc(names(p.picks.slice(0, 2).map((c) => c.key)))}. Send one, then the other.</p>` : ''}
    <div class="pr-men" role="radiogroup" aria-label="Claude’s picks">${p.picks.map((c) => `<button class="pr-man" role="radio" aria-checked="${c.key === S.pick && !other}" data-pick="${c.key}"><img src="${DATA_URL}avatars/${c.key}.svg" alt="" width="52" height="52" /><span><b class="pr-d">${esc(nameOf(c.key))}</b>${gone(c.key) ? '<i class="ok">Sent</i>' : faced(c.key) ? '' : '<i>Needs his face drawn first</i>'}<span>${esc(c.why)}</span></span></button>`).join('')}</div>
    ${p.reply ? `<p class="pr-note">${esc(p.reply)}</p>` : ''}
    ${other ? `<p class="pr-chg">These questions were written for ${esc(nameOf(S.pick))}. <button class="pr-btn pr-d" data-ask="${S.him}">Ask Claude for ${him}’s</button></p>` : ''}
    ${did.length ? `<p class="pr-note">${esc(names(did))} ${did.length > 1 ? 'have their' : 'has his'} questions.${more ? ' Want a second press conference this week? Tap another man and send his too.' : ''}</p>` : ''}
    ${p.status === 'changes' ? `<p class="pr-note">Claude has your notes: “${esc(p.notes)}” You’ll get a notice when the new ones are in.</p>` : did.length > 1 ? ''
      : `<details${open ? ' open' : ''}><summary>Ask Claude for something different</summary><textarea class="pr-q" id="prWish" rows="3" maxlength="1000" aria-label="What should change" placeholder="Someone else, tougher questions, ask about the trade…">${esc(words)}</textarea><button class="pr-btn pr-d" data-wish>Send to Claude</button></details>`}
    <p class="pr-note" role="status"${planNote ? '' : ' hidden'}>${esc(planNote)}</p>`;
  planNote = '';
}
$('prPlan').onclick = async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pick) { if (b.dataset.pick !== S.him || S.pick !== S.him) usePick(b.dataset.pick); return; }
  const notes = b.dataset.ask ? `Write a set for ${nameOf(b.dataset.ask)}.` : $('prWish').value.trim(); if (!notes) { $('prWish').focus(); return; }
  b.disabled = true;
  const { error } = await sb.from('press_plans').update({ status: 'changes', notes, updated_at: new Date().toISOString() }).eq('id', PLAN.id);
  if (error) planNote = 'That didn’t send. Try again.'; else Object.assign(PLAN, { status: 'changes', notes });
  drawPlan();
};
// he sent it: kept with the plan, so Claude learns from what he changed. A second man the same week goes next to the first.
async function planSent(him) {
  if (!PLAN || S.plan !== tagOf(PLAN) || !S.pick) return;
  const now = new Date().toISOString(), sent = [...PLAN.sent.filter((x) => x.to !== him), { to: him, topic: S.topic, questions: S.qs }];
  const { error } = await sb.from('press_plans').update({ status: 'sent', sent, sent_at: now, updated_at: now }).eq('id', PLAN.id);
  if (!error) { Object.assign(PLAN, { status: 'sent', sent }); drawPlan(); }
}

// ---------- Send it ----------
let OPEN = []; // every invite still waiting on an answer
const LINK = `${location.origin}${BASE}/podium/?up`;
const invited = () => OPEN.find((v) => v.member_key === S.him);
const message = () => `${nameOf(S.him)}, you’re up in the Press Room. ${count(S.qs.length)} question${S.qs.length === 1 ? '' : 's'} from the reporters, and you just answer out loud.${S.due ? ` Due by ${dueWords(S.due)}.` : ''}\n${LINK}`;
// what a question is made of, to tell whether he has the newest version
const print = (topic, due, ev, qs) => JSON.stringify([topic, due || null, ev || null, qs.map((q) => [q.said, q.voice, q.mood, q.text, q.by.name])]);
const ours = () => S.qs.map((q) => { const { name, from, mic: m, voice } = reporter(q.by); return { by: { name, from, mic: m }, text: q.text, mood: q.mood, said: lines(q), voice }; });
let busy = '';
function drawSend() {
  const v = invited(), him = esc(nameOf(S.him)), box = $('prSend'), same = v && print(v.topic, v.due, v.event, v.questions) === print(S.topic, S.due, group(), ours());
  const others = OPEN.filter((o) => o.member_key !== S.him);
  $('prAlso').hidden = !others.length; $('prAlso').innerHTML = `Also waiting on ${others.map((o) => `<button class="pr-lnk" data-him="${o.member_key}">${esc(nameOf(o.member_key))}</button>`).join(' ')}`;
  const share = !!navigator.share && matchMedia('(pointer:coarse)').matches, words = box.querySelector('textarea')?.value, was = box.dataset.msg;
  box.innerHTML = `<h2 class="pr-d">${v ? `Waiting on ${him}` : 'Send it'}</h2>`
    + (v ? `<p>${him} has a notice on the site. Text it to him too:</p>
      <textarea class="pr-q" id="prMsg" rows="4" aria-label="Text to send">${esc(words && was !== words && box.dataset.him === S.him ? words : message())}</textarea>
      <div class="pr-row">${share ? '<button class="pr-btn mint pr-d" data-s="text">Text it</button>' : ''}<button class="pr-btn ${share ? 'gray' : 'mint'} pr-d" data-s="copy">Copy text</button><button class="pr-btn gray pr-d" data-s="link">Copy link</button></div>
      ${same ? '' : `<p class="pr-chg">You changed something since you sent it. <button class="pr-btn pr-d" data-s="send"${busy ? ' disabled' : ''}>${busy || 'Send the changes'}</button></p>`}
      <button class="pr-lnk" data-s="off">Call it off</button>`
      : !faced(S.him) ? `<p>${him} can’t go yet. His face has to be drawn for the podium first. Your changes are saved on this device.</p>`
      : `<p>${him} gets a notice on the site, and you get a text with the link to send him. Only ${him} can answer.</p>
      <div class="pr-row"><button class="pr-btn mint pr-d" data-s="send"${busy ? ' disabled' : ''}>${busy || `Send to ${him}`}</button></div>`)
    + `<p class="pr-note" role="status"${sendNote ? '' : ' hidden'}>${esc(sendNote)}</p>`;
  box.dataset.msg = message(); box.dataset.him = S.him;
}
const tell = (t) => { sendNote = t; drawSend(); };
async function loadOpen() { const { data } = await sb.from('press_invites').select('id, member_key, topic, questions, due, event, sent_at').eq('status', 'open').order('sent_at'); OPEN = data || []; }
async function sendInvite() {
  if (!faced(S.him)) return;
  const blank = S.qs.findIndex((q) => !q.text); if (blank >= 0) { tell(`Question ${blank + 1} is empty. Write it or remove it.`); return; }
  sendNote = ''; const qs = ours(), him = S.him, old = invited()?.questions || [];
  try {
    await ready.voices;
    for (let n = 0; n < qs.length; n++) {
      busy = `Recording ${n + 1} of ${qs.length}`; drawSend();
      const q = qs[n], had = old.find((o) => o.said === q.said && o.voice === q.voice); if (had) { q.say = had.say; continue; }
      const path = `${ME.key}/press/q-${crypto.randomUUID()}.mp3`, bytes = await sayBytes(q.voice, q.said);
      const { error } = await sb.storage.from('uploads').upload(path, new Blob([bytes], { type: 'audio/mpeg' }), { contentType: 'audio/mpeg', cacheControl: '31536000' });
      if (error) throw error; q.say = sb.storage.from('uploads').getPublicUrl(path).data.publicUrl;
    }
    const { error } = await sb.rpc('press_invite', { who: him, about: S.topic, qs, by_day: S.due || null, grp: group() }); if (error) throw error;
    await loadOpen(); sendNote = 'Sent.'; planSent(him);
  } catch (e) { console.error('press', e); sendNote = `It didn’t send. ${/ElevenLabs|voice/i.test(e.message) ? e.message : 'Try again in a minute.'}`; }
  busy = ''; drawSend();
}
$('prAlso').onclick = (e) => { const k = e.target.dataset?.him; if (k) pickHim(k); };
$('prSend').onclick = async (e) => {
  const b = e.target.closest('[data-s]'); if (!b) return; const k = b.dataset.s;
  if (k === 'send') { sendInvite(); return; }
  if (k === 'text') { navigator.share({ text: $('prMsg').value }).catch(() => {}); return; }
  if (k === 'copy' || k === 'link') {
    const say2 = b.textContent;
    try { await navigator.clipboard.writeText(k === 'copy' ? $('prMsg').value : LINK); b.textContent = 'Copied'; } catch { $('prMsg').select(); b.textContent = 'Press copy'; }
    setTimeout(() => { b.textContent = say2; }, 1600); return;
  }
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Tap again to call it off'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Call it off'; }, 4000); return; }
  const { error } = await sb.rpc('press_invite_off', { it: invited().id }); if (error) { tell('That didn’t work. Try again.'); return; }
  await loadOpen(); tell('Called off. The questions are gone from his page.');
};
// the answers he already gave to these questions
async function restore() {
  ans = []; replays = false; intro();
  $('prGo').disabled = true;
  await Promise.all(S.qs.map(async (q, n) => { const b = await got(at('take', n, q.text)); if (b) try { ans[n] = await take(b); } catch {} }));
  $('prGo').disabled = false; intro();
}

// nobody's turn, or nobody signed in
function gate(words, label, to) { $('prGate').hidden = false; $('prGateT').textContent = words; $('prGateA').textContent = label; $('prGateA').href = BASE + to; }
(async () => {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  ME = await currentMember().catch(() => null) || (local ? { key: MEN.find((m) => m.face).key, is_commish: true } : null);
  if (!ME) { gate('Log in and your questions will be right here.', 'Log in', `/login/?next=${encodeURIComponent('/podium/?up')}`); return; }
  const mine = new URLSearchParams(location.search).has('up') || !ME.is_commish;
  await loadOpen().catch(() => {});
  if (mine) {
    INVITE = OPEN.find((v) => v.member_key === ME.key);
    if (!INVITE) { gate('No questions are waiting for you right now.', 'Press Room', '/press-room/'); return; }
    Object.assign(S, { him: ME.key, topic: INVITE.topic, qs: INVITE.questions });
  } else { await loadPlan().catch(() => {}); if (!faced(S.him) && !pickOf(S.him)) S.him = ME.key; }
  try { await seat(faced(S.him) ? S.him : ME.key); } catch { gate('This didn’t load. Try again in a minute.', 'Try again', '/podium/?up'); return; }
  $('prMain').hidden = false; $('prSeg').hidden = mine; restore();
  if (mine) return;
  slide(); drawSetup(); drawPlan();
  if (new URLSearchParams(location.search).has('setup')) seg.querySelector('[data-side=setup]').click();
  ready.voices = getVoices(); ready.voices.then(() => { drawSetup(); drawKept(); if (PRESS.frame.on) recordWraps(ME.key, MEN.filter((m) => m.face)).catch(() => {}); }, (e) => err(e.message));
})();
