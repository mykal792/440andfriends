// The press conference test page (src/pages/press-lab.astro), commish only. Two sides:
//   What he sees = the player's whole job: hear a question, answer it, redo it or go on, watch it back, submit.
//   Setup        = the commish's: each reporter's name + voice; per question who asks, how he opens and our guy's face.
// Submit posts it for the league (send(): one MP3 in the 'uploads' bucket + a press_conferences row, migration 075), and the
// Press Room (press-room.js) plays it. The questions' words go to ElevenLabs through the Edge Function press-voice. Voices already bought and
// answers already given are kept on this device (Cache Storage), so a reload picks up where he left off for free.
import { stage } from './press-stage.js';
import { lipSync } from './lipsync.js';
import { brows, hear as listen } from './press-mood.js';
import { REST } from './press-mouths.js';
import { RATE, decode, level, peakOf } from './press-sound.js';
import { player } from './press-player.js';
import { recorder } from './press-recorder.js';
import { currentMember, sb } from './supabase.js';
import { mp3, pack } from './press-tape.js';
import { PRESS } from '../data/league.js';

const $ = (id) => document.getElementById(id), root = $('pr');
const svg = root.querySelector('.pr-svg'), man = svg && stage(svg);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------- what the commish set up (this device) ----------
const fresh = () => PRESS.sample.map((q) => ({ ...q }));
const S = { who: {}, set: PRESS.set, topic: PRESS.topic, qs: fresh() };
try { const was = JSON.parse(localStorage.getItem('pr-setup') || 'null'); if (was?.set === PRESS.set) Object.assign(S, was); else if (was?.who) S.who = was.who; } catch {}
const keep = () => { try { localStorage.setItem('pr-setup', JSON.stringify(S)); } catch {} };
const reporter = (id) => { const r = PRESS.reporters.find((p) => p.id === id) || PRESS.reporters[0]; return { ...r, voice: '', ...S.who[r.id] }; };

// what the voice says: how this reporter opens, then the question (only the question is written on the screen)
const lines = (q) => {
  const r = reporter(q.by), fill = { him: root.dataset.him, me: r.name, first: r.name.split(' ')[0], from: r.aloud || r.from };
  return `${(PRESS.intros[q.intro]?.say || '').replace(/\{(\w+)\}/g, (_, k) => fill[k])} ${q.text}`.trim();
};
const voiced = (n) => speak(reporter(S.qs[n].by).voice, lines(S.qs[n]));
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
const spoken = new Map(); // voice|text -> promise of samples, so a question is never asked for twice at once
function speak(voice, text) {
  const id = `${voice}|${text}`;
  if (!spoken.has(id)) {
    const go = (async () => {
      if (!voice) throw new Error('No voice for this reporter yet.');
      const key = at('voice', voice, text); let bytes = await got(key);
      if (!bytes) { bytes = await (await ask({ action: 'say', text, voice })).arrayBuffer(); await put(key, bytes.slice(0)); }
      return level(await decode(bytes));
    })();
    go.catch(() => spoken.delete(id)); spoken.set(id, go);
  }
  return spoken.get(id);
}
let list = [];
const ready = { voices: Promise.resolve() };
async function getVoices() {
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

const film = man && player(man, {
  part: (p) => { tag(p?.kind === 'q' ? reporter(S.qs[p.i].by) : null); if (step === 'review') mark(p?.i ?? -1); },
  tick: (t, dur) => { if (step !== 'review') return; pos.value = Math.round(1000 * t / dur); pos.style.setProperty('--at', `${100 * t / dur}%`); $('prTime').textContent = `${clock(t)} / ${clock(dur)}`; },
  state: (on) => { if (step === 'took' || step === 'review') face(on ? 'pause' : 'play'); },
  end: () => { if (step === 'ask') go('yours'); },
});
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
  root.querySelectorAll('#prSteps i').forEach((d, k) => { d.className = ans[k] ? 'did' : ''; d.classList.toggle('at', k === i); });
  if (!$('prAsk').hidden) { $('prNo').textContent = `Question ${i + 1} of ${n}`; $('prWho').textContent = r.name; $('prFrom').textContent = r.from; $('prText').textContent = S.qs[i].text; }
  mic.disabled = to === 'work' || to === 'send' || to === 'ask' && !asked[i]; mic.classList.toggle('call', to === 'yours');
  if (to === 'ask') { face('mic'); pill(left); pill(right); say.textContent = asked[i] ? 'Listen…' : `${r.name} is standing up…`; }
  if (to === 'yours') { face('mic'); pill(left, asked[i] ? 'Hear it' : '', hear); pill(right); say.textContent = note || 'Your turn. Tap the mic and answer.'; note = ''; }
  if (to === 'live') { face('stop'); pill(left); pill(right); say.textContent = 'You’re live. Tap when you’re done.'; }
  if (to === 'work') { face('play'); pill(left); pill(right); say.textContent = 'One second…'; }
  if (to === 'took') { face('play'); pill(left, 'Redo', () => { film.stop(); go('yours'); }); pill(right, replays || last ? 'Finish' : 'Next', next); say.textContent = 'That’s how it’ll look. Happy with it?'; }
  if (to === 'review') { face('play'); pill(left); pill(right, film.clip && 'Submit', send); say.textContent = note || (film.clip ? 'Watch it back, then submit. It goes up for the whole league.' : 'Putting it together…'); note = ''; }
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
    const me = root.dataset.who, song = await mp3(clip.blob, RATE, (k) => { say.textContent = `Sending… ${Math.round(k * 90)}%`; });
    const path = `${me}/press/${crypto.randomUUID()}.mp3`, up = await sb.storage.from('uploads').upload(path, song, { contentType: 'audio/mpeg', cacheControl: '31536000' });
    if (up.error) throw up.error;
    const row = { member_key: me, topic: S.topic, dur: clip.dur, audio_url: sb.storage.from('uploads').getPublicUrl(path).data.publicUrl,
      clip: pack(clip, (p) => { const { by, text } = S.qs[p.i], { name, from, mic: m } = reporter(by); return { by: { name, from, mic: m }, text }; }) };
    const { data, error } = await sb.from('press_conferences').insert(row).select('id').single();
    if (error) { sb.storage.from('uploads').remove([path]); throw error; }
    $('prSee').href = `${$('prSee').dataset.room}#p-${data.id}`;
  } catch (e) { console.error('press', e); note = 'It didn’t send. Your answers are safe. Check your connection and tap Submit again.'; go('review'); return; }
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
function intro() {
  const n = S.qs.findIndex((_, k) => !ans[k]), some = ans.some(Boolean);
  $('prGo').textContent = !some ? 'Start' : n < 0 ? 'Watch it back' : `Pick up at question ${n + 1}`; $('prFresh').hidden = !some;
  i = Math.max(0, n); go('intro');
}
$('prGo').onclick = () => { hush(); next(); }; $('prFresh').onclick = again;

// ---------- setup ----------
const seg = root.querySelector('.pr-seg'), slide = () => { const b = seg.querySelector('.on'), t = seg.firstElementChild; t.style.left = b.offsetLeft + 'px'; t.style.width = b.offsetWidth + 'px'; };
seg.onclick = (e) => {
  const b = e.target.closest('[data-side]'); if (!b || b.classList.contains('on')) return;
  if (rec.live) { rec.stop(); return; }
  seg.querySelectorAll('[data-side]').forEach((o) => { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b); }); slide();
  const set = b.dataset.side === 'setup'; film.stop(); $('prSetup').hidden = !set; $('prPlayer').hidden = set;
  if (!set) restore();
};
new ResizeObserver(slide).observe(seg);
function drawSetup() {
  $('prReps').innerHTML = PRESS.reporters.map((p) => { const r = reporter(p.id); return `<div class="pr-rep" data-id="${p.id}">
    <label><span>${esc(p.kind)}</span><input data-f="name" value="${esc(r.name)}" maxlength="30" aria-label="${esc(p.kind)}: name" /></label>
    <span class="pr-pick"><select data-f="voice" aria-label="${esc(r.name)}: voice"${list.length ? '' : ' disabled'}>${list.length ? list.map((v) => `<option value="${esc(v.id)}"${v.id === r.voice ? ' selected' : ''}>${esc(v.about ? `${v.name} (${v.about})` : v.name)}</option>`).join('') : '<option>No voice yet</option>'}</select></span>
    <button class="pr-btn pr-d" data-hear${list.length ? '' : ' disabled'}>Hear</button></div>`; }).join('');
  $('prTopic').value = S.topic;
  const pick = (f, label, now, opts) => `<label><span>${label}</span><span class="pr-pick"><select data-f="${f}">${opts.map(([v, t]) => `<option value="${v}"${v === now ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></span></label>`;
  $('prQs').innerHTML = S.qs.map((q, n) => `<div class="pr-qrow" data-n="${n}"><textarea class="pr-q" rows="2" maxlength="320" aria-label="Question ${n + 1}">${esc(q.text)}</textarea>
    ${pick('by', 'Who asks', q.by, PRESS.reporters.map((p) => [p.id, reporter(p.id).name]))}${pick('intro', 'How they open', q.intro, Object.entries(PRESS.intros).map(([k, v]) => [k, v.label]))}${pick('mood', 'His face', q.mood, Object.entries(PRESS.moods))}</div>`).join('');
}
const err = (t) => { $('prVNote').textContent = t; $('prVNote').hidden = !t; };
$('prReps').onchange = (e) => {
  const id = e.target.closest('.pr-rep')?.dataset.id, f = e.target.dataset.f; if (!f) return;
  const v = e.target.value.trim(); S.who[id] = { ...S.who[id], [f]: v || PRESS.reporters.find((p) => p.id === id)[f] }; keep(); asked = []; if (f === 'name') drawSetup();
};
$('prReps').onclick = async (e) => {
  const b = e.target.closest('[data-hear]'); if (!b) return;
  const id = b.closest('.pr-rep').dataset.id, r = reporter(id), n = S.qs.findIndex((q) => q.by === id);
  if (n < 0) { err(`${r.name} has no question to read.`); return; }
  hush(); err(''); film.wake(); b.disabled = true; b.textContent = '…';
  try { film.show([{ kind: 'q', i: n, x: await voiced(n) }]); await film.play(); } catch (x) { err(x.message); }
  b.disabled = false; b.textContent = 'Hear';
};
$('prQs').onchange = (e) => { const q = S.qs[+e.target.closest('.pr-qrow').dataset.n], f = e.target.dataset.f; if (f) q[f] = e.target.value; else { const t = e.target.value.replace(/\s+/g, ' ').trim(); if (t) q.text = t; else e.target.value = q.text; } keep(); asked = []; };
$('prTopic').onchange = (e) => { S.topic = e.target.value.replace(/\s+/g, ' ').trim() || PRESS.topic; e.target.value = S.topic; keep(); };
$('prReset').onclick = () => { S.qs = fresh(); keep(); asked = []; drawSetup(); };
// the answers he already gave to these questions
async function restore() {
  ans = []; replays = false; intro();
  $('prGo').disabled = true;
  await Promise.all(S.qs.map(async (q, n) => { const b = await got(at('take', n, q.text)); if (b) try { ans[n] = await take(b); } catch {} }));
  $('prGo').disabled = false; intro();
}

(async () => {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const me = local ? { is_commish: true } : await currentMember().catch(() => null), ok = !!(me?.is_commish && man);
  $('prMain').hidden = !ok; $('prGate').hidden = ok; if (me) $('prGate').querySelector('a').hidden = true;
  if (!ok) return;
  document.title = 'Press conference | 440 & Friends';
  slide(); drawSetup(); restore();
  ready.voices = getVoices(); ready.voices.then(drawSetup, (e) => err(e.message));
})();
