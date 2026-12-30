// Hold'em voice chat (owner, Dec 2026): everyone who taps Join voice at the table hears everyone else. Audio only.
// Phones talk straight to each other (WebRTC, one link per pair: fine for a 10-seat table of voices). The site's
// Supabase Realtime does the introductions: channel `poker-voice-<table>`, presence = who's in voice (+ muted),
// broadcast 'sig' = the offer / answer / network notes between two of them. Nothing is recorded or stored.
// Networks that block direct links (some cell / work ones) go through Cloudflare's TURN relay: the Edge Function
// `voice-turn` hands out short-lived logins (supabase/functions/voice-turn); not deployed or no key = free STUN only.
// Who starts each link: the one whose key sorts first sends the offer; the other answers.
// Staying on (owner, Dec 2026: "why do you disconnect when I close out of the app or switch pages?"): a phone stops the mic
// when the browser goes to the background, and a page that's left takes its call with it. So the call remembers you
// wanted voice (localStorage `cv-want`, kept fresh every 20 s while on; only Leave clears it) and puts you back in by itself
// when you come back (page shown again, a new page of the site, Realtime reconnecting) within 20 minutes. Coming back
// also checks the call: a dead mic or a failed link starts it again. If the browser won't give the mic back without a tap,
// the state says `lost` and the pages show "Rejoin voice".
// Mute = my own mic only, never what I hear. But a browser can refuse to play the others (or stop them: a phone call, another app)
// while my mic keeps going: they hear me, I hear nobody (Coyne, Dec 2026). hear() starts every voice again; when the browser says no,
// `deaf` is on: I'm told to tap, everyone else sees "No sound" on my tile, and any tap tries again (card-voice.js).

import { micOn, micOff } from './audio-mix.js';

const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];

export function createVoice({ sb, me, tid, onChange }) {
  let ch = null, mic = null, ice = STUN, on = false, muted = false, ctx = null, loop = 0;
  const peers = new Map();       // key -> { pc, audio, an, buf, talk, muted, pend: [] }
  let meAn = null, meBuf = null, meTalk = false, meLast = 0;
  let lost = false, resuming = false, beat = 0, deaf = false;
  const WANT = 'cv-want', FRESH = 20 * 60e3;
  const wanted = () => { try { const w = JSON.parse(localStorage.getItem(WANT) || 'null'); return w && w.me === me && w.tid === String(tid) && Date.now() - w.at < FRESH ? w : null; } catch (e) { return null; } };
  const keepWant = () => { try { localStorage.setItem(WANT, JSON.stringify({ me, tid: String(tid), at: Date.now(), muted })); } catch (e) {} };
  const dropWant = () => { try { localStorage.removeItem(WANT); } catch (e) {} };
  let here = new Map();          // key -> presence (everyone in voice but me), seen even before I join
  const box = document.createElement('div'); box.hidden = true; document.body.appendChild(box);
  const change = () => onChange?.(state());

  function state() {
    const list = {};
    for (const [k, m] of here) { const p = peers.get(k); list[k] = { talk: !!p?.talk, muted: !!m.muted, deaf: !!m.deaf, ok: !on || ['connected', 'completed'].includes(p?.pc?.iceConnectionState) }; }
    if (on) list[me] = { talk: meTalk, muted, deaf, ok: true };
    return { on, muted, deaf: on && deaf, lost: !on && lost, people: list };
  }
  const send = (to, kind, data) => ch?.send({ type: 'broadcast', event: 'sig', payload: { to, from: me, kind, data } });

  const track = () => ch?.track({ muted, deaf, at: Date.now() });
  // play everyone (again); true = all of them are really coming out of the speaker
  async function hear() {
    try { ctx?.resume()?.catch(() => {}); } catch (e) {}
    const all = [...peers.values()].filter((p) => p.audio.srcObject);
    const ok = (await Promise.all(all.map((p) => p.audio.play().then(() => true, (e) => e?.name !== 'NotAllowedError' && !p.audio.paused)))).every(Boolean);
    // someone who left meanwhile doesn't count
    const now = on && !ok && [...peers.values()].some((p) => p.audio.srcObject && p.audio.paused);
    if (now !== deaf) { deaf = now; if (on) track()?.catch?.(() => {}); change(); }
    return !deaf;
  }

  function analyser(stream) {
    if (!ctx) return [null, null];
    try { const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an); return [an, new Uint8Array(an.fftSize)]; }
    catch (e) { return [null, null]; }
  }
  const level = (an, buf) => { if (!an) return 0; an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; return Math.sqrt(s / buf.length); };
  function watch() {      // who's talking, ~10 times a second (a short hold so the glow doesn't flicker)
    clearInterval(loop);
    loop = setInterval(() => {
      let moved = false;
      const now = Date.now();
      for (const p of peers.values()) {
        const t = level(p.an, p.buf) > 4.5;
        if (t) p.last = now;
        const v = !p.muted && now - (p.last || 0) < 350;
        if (v !== p.talk) { p.talk = v; moved = true; }
      }
      if (level(meAn, meBuf) > 4.5) meLast = now;
      const mv = !muted && now - meLast < 350;
      if (mv !== meTalk) { meTalk = mv; moved = true; }
      if (moved) change();
    }, 100);
  }

  function peer(k) {
    let p = peers.get(k);
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: ice });
    const audio = document.createElement('audio'); audio.autoplay = true; audio.playsInline = true; box.appendChild(audio);
    p = { pc, audio, an: null, buf: null, talk: false, muted: false, pend: [] };
    peers.set(k, p);
    audio.onpause = () => setTimeout(() => { if (on && peers.get(k) === p && audio.paused && !document.hidden) hear(); }, 300);
    mic.getTracks().forEach((t) => pc.addTrack(t, mic));
    pc.onicecandidate = (e) => { if (e.candidate) send(k, 'ice', e.candidate.toJSON()); };
    pc.ontrack = (e) => {
      const st = e.streams[0] || new MediaStream([e.track]);
      audio.srcObject = st; hear();
      [p.an, p.buf] = analyser(st);
      change();
    };
    pc.oniceconnectionstatechange = () => {
      change();
      if (pc.iceConnectionState === 'failed') { drop(k); if (on && me < k) setTimeout(() => { if (on && here.has(k) && !peers.has(k)) offer(k); }, 1000); }
    };
    return p;
  }
  function drop(k) {
    const p = peers.get(k); if (!p) return;
    try { p.pc.close(); } catch (e) {}
    p.audio.srcObject = null; p.audio.remove();
    peers.delete(k); change();
  }
  async function offer(k) {
    const p = peer(k);
    const o = await p.pc.createOffer(); await p.pc.setLocalDescription(o);
    send(k, 'offer', p.pc.localDescription.toJSON());
  }
  async function onSig({ to, from, kind, data }) {
    if (!on || to !== me || from === me) return;
    try {
      if (kind === 'offer') {
        if (peers.has(from)) drop(from);        // a fresh start from him
        const p = peer(from);
        await p.pc.setRemoteDescription(data);
        for (const c of p.pend.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
        const a = await p.pc.createAnswer(); await p.pc.setLocalDescription(a);
        send(from, 'answer', p.pc.localDescription.toJSON());
      } else if (kind === 'answer') {
        const p = peers.get(from); if (!p || p.pc.signalingState !== 'have-local-offer') return;
        await p.pc.setRemoteDescription(data);
        for (const c of p.pend.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
      } else if (kind === 'ice') {
        const p = peers.get(from); if (!p) return;
        if (p.pc.remoteDescription) await p.pc.addIceCandidate(data).catch(() => {}); else p.pend.push(data);
      }
    } catch (e) { console.warn('voice', kind, e); }
  }
  function sync() {
    const ps = ch.presenceState();
    here = new Map();
    for (const [k, metas] of Object.entries(ps)) if (k !== me && metas.length) here.set(k, metas[metas.length - 1]);
    for (const k of [...peers.keys()]) if (!here.has(k)) drop(k);
    if (on) for (const [k, m] of here) {
      if (!peers.has(k) && me < k) offer(k).catch((e) => console.warn('voice offer', e));
      const p = peers.get(k); if (p) p.muted = !!m.muted;
    }
    change();
  }
  // listen from the start (who's on voice shows before you join); you only show up once you join
  function open() {
    ch = sb.channel('poker-voice-' + tid, { config: { broadcast: { self: false }, presence: { key: me } } });
    ch.on('broadcast', { event: 'sig' }, ({ payload }) => onSig(payload)).on('presence', { event: 'sync' }, sync)
      .subscribe((status) => { if (status !== 'SUBSCRIBED') return; if (on) track().catch(() => {}); else resume(); });
  }
  open();

  async function join() {
    if (on) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error('This browser can\'t do voice chat.');
    // iPhone: the table sounds set the audio session (audio-mix.js), and in anything but
    // 'play-and-record' Safari refuses the mic even when it's allowed (owner: "blocked" with every setting on Allow).
    micOn();
    // ask for the mic first, inside the tap (iPhone needs that)
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .catch((e) => {
        micOff();
        const name = e?.name || '';
        if (name === 'NotFoundError') throw new Error('No microphone found on this device.');
        if (name !== 'NotAllowedError' && name !== 'SecurityError') throw new Error(`The microphone wouldn't start (${name || 'unknown'}). Close other apps using it and try again.`);
        const er = new Error('The microphone is blocked. Allow it for this site in your browser settings.'); er.blocked = true; throw er;
      });
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); await ctx.resume(); } catch (e) { ctx = null; }
    [meAn, meBuf] = analyser(mic);
    const slow = (pr, ms) => Promise.race([pr, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);
    try {
      const { data } = await slow(sb.functions.invoke('voice-turn', { body: {} }), 6000);
      if (data?.iceServers?.length) ice = data.iceServers;
    } catch (e) { ice = STUN; }
    on = true; muted = false; deaf = false;
    try { await slow(ch.track({ muted: false, at: Date.now() }), 8000); }      // presence sync then starts the links
    catch (e) { on = false; mic.getTracks().forEach((t) => t.stop()); mic = null; micOff(); throw new Error('Couldn\'t reach voice chat. Check your connection and try again.'); }
    sync();
    lost = false; keepWant(); clearInterval(beat); beat = setInterval(keepWant, 20000);
    watch(); change();
  }
  // stop the call; `forget` = the person tapped Leave (don't bring it back)
  async function stop(forget) {
    if (forget) { dropWant(); lost = false; }
    if (!on) { change(); return; }
    on = false; clearInterval(beat);
    for (const k of [...peers.keys()]) drop(k);
    mic?.getTracks().forEach((t) => t.stop()); mic = null;
    clearInterval(loop);
    try { await ch?.untrack(); } catch (e) {}
    try { ctx?.close(); } catch (e) {}
    micOff();
    ctx = null; meAn = null;
    change();
  }
  // back in by itself if he was on voice a moment ago (see the top)
  async function resume() {
    const w = wanted();
    if (on || resuming || !w || !ch) return;
    resuming = true;
    try { await join(); if (w.muted) mute(true); }
    catch (e) { lost = true; change(); }
    finally { resuming = false; }
  }
  // coming back to the page: wake the sound, re-announce, and start again if the mic or a link died in the background
  async function check() {
    if (document.hidden) return;
    if (!on) { resume(); return; }
    hear();
    track()?.catch(() => {});
    const dead = !mic || mic.getAudioTracks().some((t) => t.readyState === 'ended')
      || [...peers.values()].some((p) => ['failed', 'closed'].includes(p.pc.iceConnectionState) || p.pc.connectionState === 'failed');
    if (dead) { const m = muted; await stop(false); try { await join(); if (m) mute(true); } catch (e) { lost = true; change(); } }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(check, 600); });
  addEventListener('pageshow', (e) => { if (e.persisted) setTimeout(check, 300); });
  addEventListener('online', () => setTimeout(check, 800));
  function mute(v) {
    muted = !!v;
    if (on) keepWant();
    mic?.getAudioTracks().forEach((t) => { t.enabled = !muted; });
    track();
    change();
  }
  // leaving the page takes the call with it, but not the wish: the next page of the site (or this one, back) picks it up
  addEventListener('pagehide', () => { if (on) keepWant(); stop(false); });
  const leave = () => stop(true);
  return { join, leave, mute, state, resume, hear };
}
