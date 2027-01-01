// Video faces at the card table (owner, Dec 2026: "change the avatar faces to a little mini feed of the person's face"). Used by the real
// poker table (table-cams.js) and the test page /poker/?demo=video (video-test.js).
// Voice goes phone to phone (poker-voice.js); video must not, or ten guys would each send nine copies. Here each device sends its camera
// ONCE to Cloudflare's Realtime SFU, which passes it to the others. The Edge Function `table-video` carries the set-up notes (it holds the
// app's secret). Who has a camera on = Supabase Realtime presence on `table-video-<room>`: { cam: { s: session, t: track } }.
// Small on purpose (the circles are tiny): VID below, about 0.2 Mbps a face. Nothing is recorded.
// Two connections, as Cloudflare suggests: one that sends my camera, one that gets everybody's. Changes to the second one wait in line
// (`queue`): two at once would trip over each other.
// createVideo() = the connections, one per device and room; viewer() = the circles on one page. A game opened over the Stoop looks at the Stoop's own
// pictures through a viewer of its own, so the camera never stops and nothing is fetched twice (table-cams.js).
// 15 a second, not more: every picture a phone sends or gets is heat (owner, Jan 2027).
const VID = { side: 240, fps: 15, bps: 160000 };
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

// id = this device in the room (one person may be there on two devices)
export function createVideo({ sb, id, room, onChange, hidden = false }) {
  let ch = null, cam = null, sending = null, mine = null, on = false, note = '', busy = false, ice = null, closed = false;
  let here = new Map();             // device id -> { s, t } or null (there, camera off)
  let recv = null;                  // { pc, session }
  const have = new Map();           // device id -> { s, t, mid }
  const pics = new Map();           // device id -> the stream
  let line = Promise.resolve(), again = 0, tries = 0, awayAt = 0;
  const change = () => onChange?.(state());
  const state = () => ({ on, hidden, note, busy, here: [...here.keys()], showing: [...pics.keys()], cams: [...here.values()].filter(Boolean).length });

  async function call(action, body = {}) {
    const { data, error } = await sb.functions.invoke('table-video', { body: { action, ...body } });
    if (error || !data || data.error) {
      const e = new Error(data?.error || 'Video isn\'t answering.');
      e.setup = !!data?.setup || error?.context?.status === 404;      // 404 = the function isn't there yet
      throw e;
    }
    return data;
  }
  // networks that block direct links go through the same relay voice uses
  const relay = () => (ice ||= Promise.race([sb.functions.invoke('voice-turn', { body: {} }), nap(6000).then(() => ({}))])
    .then(({ data }) => (data?.iceServers?.length ? data.iceServers : STUN), () => STUN));
  const link = async () => new RTCPeerConnection({ iceServers: await relay(), bundlePolicy: 'max-bundle' });
  const up = (pc, ms = 12000) => new Promise((yes, no) => {
    const t = setTimeout(() => done(new Error('Couldn\'t connect to video on this network.')), ms);
    const done = (e) => { clearTimeout(t); pc.removeEventListener('connectionstatechange', look); e ? no(e) : yes(); };
    const look = () => { if (pc.connectionState === 'connected') done(); else if (['failed', 'closed'].includes(pc.connectionState)) done(new Error('Couldn\'t connect to video on this network.')); };
    pc.addEventListener('connectionstatechange', look); look();
  });

  // ---- the little pictures: who -> what his camera sends (viewer() draws them) ----
  const show = (k, stream) => pics.set(k, stream), hide = (k) => pics.delete(k);

  // ---- my camera ----
  async function openCam() {
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error('This browser can\'t do video.');
    return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: VID.fps, max: 30 } } })
      .catch((e) => {
        if (e?.name === 'NotFoundError') throw new Error('No camera found on this device.');
        if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') throw new Error('The camera is blocked. Allow it for this site in your browser settings, then try again.');
        throw new Error(`The camera wouldn't start (${e?.name || 'unknown'}). Close other apps using it and try again.`);
      });
  }
  async function send() {
    const track = cam.getVideoTracks()[0], pc = await link();
    sending = pc;
    try {
      const { width = 320, height = 240 } = track.getSettings();
      const tx = pc.addTransceiver(track, { direction: 'sendonly', sendEncodings: [{ maxBitrate: VID.bps, maxFramerate: VID.fps, scaleResolutionDownBy: Math.max(1, Math.min(width, height) / VID.side) }] });
      const { sessionId } = await call('new');
      await pc.setLocalDescription(await pc.createOffer());
      const name = 'cam-' + crypto.randomUUID();
      const r = await call('push', { session: sessionId, track: name, mid: tx.mid, sdp: pc.localDescription.sdp });
      const bad = r.tracks?.find((t) => t.errorCode); if (bad) throw new Error(bad.errorDescription || 'The camera didn\'t go through.');
      await pc.setRemoteDescription(r.sessionDescription);
      await up(pc);
      if (sending !== pc || !on) { pc.close(); return; }
      mine = { s: sessionId, t: name };       // only now: the others can't fetch it before it's flowing
      pc.addEventListener('connectionstatechange', () => { if (sending === pc && pc.connectionState === 'failed') resend(); });
      await tell();
    } catch (e) { if (sending === pc) sending = null; pc.close(); throw e; }
  }
  const tell = () => ch.track({ cam: mine, at: Date.now() }).catch(() => {});
  function stopSend() { const pc = sending; sending = null; mine = null; pc?.close(); }
  let resending = 0;
  async function resend() {
    if (!on || closed) return;
    stopSend(); tell();
    const n = ++resending;
    for (const wait of [500, 3000, 8000]) {
      await nap(wait);
      if (!on || closed || n !== resending) return;
      try { await send(); note = ''; change(); return; } catch (e) { note = e.message; change(); if (e.setup) return; }
    }
  }
  let starting = 0;
  async function start() {
    if (on || busy) return;
    busy = true; note = ''; change();
    const n = ++starting;
    let got; try { got = await openCam(); } catch (e) { if (n !== starting) return; busy = false; note = e.message; change(); return; }
    if (n !== starting) { got.getTracks().forEach((t) => t.stop()); return; }        // he left the table while the browser was asking
    cam = got; on = true; show(id, cam); change();
    cam.getVideoTracks()[0].addEventListener('ended', () => { if (on) stop(); });
    let again = false;
    try { await send(); } catch (e) { note = e.setup ? 'setup' : e.message; again = !e.setup; }       // my own picture still shows
    if (n !== starting) return;
    busy = false; change();
    if (again) resend();
  }
  function stop() {
    starting++; busy = false; on = false; resending++; stopSend(); hide(id);
    cam?.getTracks().forEach((t) => t.stop()); cam = null; note = '';
    tell(); change();
  }

  // ---- everyone else's ----
  const queue = (job) => { line = line.then(job, job); return line; };
  function dropRecv() { recv?.pc.close(); recv = null; for (const k of [...have.keys()]) hide(k); have.clear(); }
  const wanted = () => new Map(hidden || closed ? [] : [...here].filter(([, c]) => c));
  async function fetchFaces() {
    const want = wanted();
    if (!want.size) { if (recv) { dropRecv(); change(); } return; }
    // gone, or on a new connection
    const old = [...have].filter(([k, h]) => want.get(k)?.t !== h.t);
    if (old.length) { old.forEach(([k]) => { have.delete(k); hide(k); }); await call('close', { session: recv.session, mids: old.map(([, h]) => h.mid) }).catch(() => {}); }
    const add = [...want].filter(([k]) => !have.has(k));
    if (add.length) {
      if (!recv) {
        const pc = await link(), { sessionId } = await call('new').catch((e) => { pc.close(); throw e; });
        recv = { pc, session: sessionId };
        pc.addEventListener('connectionstatechange', () => { if (recv?.pc === pc && pc.connectionState === 'failed') queue(() => { if (recv?.pc === pc) { dropRecv(); change(); } }).then(sync); });
      }
      const { pc, session } = recv;
      const r = await call('pull', { session, tracks: add.map(([, c]) => c) });
      if (r.requiresImmediateRenegotiation && r.sessionDescription) {
        await pc.setRemoteDescription(r.sessionDescription);
        await pc.setLocalDescription(await pc.createAnswer());
        await call('answer', { session, sdp: pc.localDescription.sdp });
      }
      let missed = 0;
      for (const [k, c] of add) {
        const t = r.tracks?.find((x) => x.trackName === c.t && !x.errorCode && x.mid != null);
        const track = t && pc.getTransceivers().find((x) => x.mid === t.mid)?.receiver.track;
        if (!track) { missed++; continue; }
        have.set(k, { ...c, mid: t.mid }); show(k, new MediaStream([track]));
      }
      if (missed) throw new Error('missed');      // his picture wasn't flowing yet: again in a moment
    }
    tries = 0; change();
  }
  function sync() {
    clearTimeout(again);
    return queue(async () => {
      try { await fetchFaces(); }
      catch (e) {
        if (e.message !== 'missed') dropRecv();
        if (e.setup) note = 'setup'; else if (tries++ < 6) again = setTimeout(sync, 1000 * tries); else note = 'Some faces aren\'t coming through.';
        change();
      }
    });
  }
  // not getting anyone's pictures: the avatars come back, and my phone stops working on them
  function setHidden(v) { hidden = !!v; tries = 0; change(); return sync(); }

  // ---- who's here ----
  ch = sb.channel('table-video-' + room, { config: { presence: { key: id } } });
  ch.on('presence', { event: 'sync' }, () => {
    // the same man can be here twice (his seat on the Stoop with a washers match open over it): the one with the camera on counts
    here = new Map(Object.entries(ch.presenceState()).filter(([k, m]) => k !== id && m.length).map(([k, m]) => [k, m.filter((x) => x.cam).sort((a, b) => b.at - a.at)[0]?.cam || null]));
    tries = 0; change(); sync();
  }).subscribe((s) => { if (s === 'SUBSCRIBED') tell(); });

  // a phone stops the camera in the background, and Cloudflare lets go of a silent one after 30 seconds: start fresh when he's back
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { awayAt = Date.now(); return; }
    const long = Date.now() - awayAt > 15000;
    tell();
    if (on && cam?.getVideoTracks()[0]?.readyState === 'ended') { stop(); start(); } else if (on && long) resend();
    if (long) queue(() => { dropRecv(); change(); }).then(sync);
  });
  addEventListener('pagehide', (e) => { if (e.persisted) { if (on) stop(); return; } closed = true; stop(); dropRecv(); ch.unsubscribe(); });

  // how much is going through, in bits a second (the test page shows it)
  let last = null;
  async function load() {
    const sum = async (pc, type, key) => { let n = 0; if (pc) (await pc.getStats()).forEach((s) => { if (s.type === type) n += s[key] || 0; }); return n; };
    const now = { at: Date.now(), out: await sum(sending, 'outbound-rtp', 'bytesSent'), in: await sum(recv?.pc, 'inbound-rtp', 'bytesReceived') };
    const p = last; last = now;
    if (!p) return { out: 0, in: 0 };
    const per = (a, b) => Math.max(0, ((a - b) * 8000) / (now.at - p.at));
    return { out: per(now.out, p.out), in: per(now.in, p.in) };
  }
  return { start, stop, setHidden, state, pics, load };
}

// The circles on one page: set(pics) after every change, paint(stage) right after every redraw, rest(true) = this page is covered, stop drawing them.
export function viewer(id) {
  const vids = new Map();           // device id -> its circle (.pk-cam with the <video> in it), kept for good so a redraw never restarts it
  let still = false;
  const play = (v) => { if (!still) v.play().catch(() => {}); };
  function show(k, stream) {
    let box = vids.get(k), v = box?.firstChild;
    if (!box) {
      box = document.createElement('span'); box.className = 'pk-cam' + (k === id ? ' me' : '');
      v = box.appendChild(document.createElement('video')); v.muted = true; v.autoplay = !still; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      v.disablePictureInPicture = true;
      v.addEventListener('playing', () => box.classList.add('ok'));       // the avatar stays up until there's a picture
      vids.set(k, box);
    }
    if (v.srcObject !== stream) { box.classList.remove('ok'); v.srcObject = stream; play(v); }
  }
  function hide(k) { const box = vids.get(k); if (!box) return; box.firstChild.srcObject = null; box.remove(); vids.delete(k); }
  function set(pics) { for (const k of [...vids.keys()]) if (!pics.has(k)) hide(k); for (const [k, s] of pics) show(k, s); }
  function rest(v) { if (still === !!v) return; still = !!v; for (const { firstChild: x } of vids.values()) { x.autoplay = !still; if (still) x.pause(); else play(x); } }
  // put each picture in its seat's circle. Called right after every redraw: back in the page within the same step, a video never stops.
  function paint(stage) {
    stage.querySelectorAll('.pk-seat[data-k]').forEach((el) => {
      const f = el.querySelector('.pk-face'), box = vids.get(el.dataset.k), old = f?.querySelector('.pk-cam');
      if (!f) return;
      if (old && old !== box) old.remove();
      if (box && box.parentNode !== f) { f.insertBefore(box, f.querySelector('.pk-clock')); const v = box.firstChild; if (v.paused) play(v); }
    });
    // the slouch couch: a guy who hopped on with his camera going has it over his head (his box moves there from the seat, still playing)
    stage.querySelectorAll('.sc-g[data-k]').forEach((g) => {
      const box = vids.get(g.dataset.k), old = g.querySelector('.sc-cam');
      if (old && (!box || old.firstChild !== box)) old.remove();
      g.classList.toggle('cam', !!box);
      if (!box || g.contains(box)) return;
      const f = document.createElement('span'); f.className = 'sc-cam'; f.append(box); g.append(f);
      const v = box.firstChild; if (v.paused) play(v);
    });
  }
  const back = () => { if (!document.hidden) vids.forEach((box) => play(box.firstChild)); };      // a phone stops them in the background
  document.addEventListener('visibilitychange', back);
  return { set, paint, rest };
}
