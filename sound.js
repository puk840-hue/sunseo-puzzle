// 배경음악과 효과음: sounds 폴더의 음원을 들려준다. 음원은 sounds/make.py로 만들었다
const Sound = (() => {
  // len: 한 바퀴의 길이(초). 파일 앞뒤로 PAD초씩 여유가 있어서 그 안쪽만 되풀이하면 이음매가 없다
  const PAD = 0.25;
  const SONGS = {
    walk: { name: '산책', desc: '기타와 플루트', len: 73.846145 },
    box: { name: '오르골', desc: '오르골과 하프의 왈츠', len: 65.454535 },
    hop: { name: '통통', desc: '마림바와 클라리넷', len: 65.084739 },
    night: { name: '별밤', desc: '조용한 피아노와 첼로', len: 82.285714 },
    eolssu: { name: '얼쑤', desc: '현을 뜯는 굿거리 가락', len: 76.190476 },
    arcade: { name: '신나게', desc: '드럼과 나팔이 있는 밴드', len: 60 },
  };
  // 효과음 파일: 조각 소리 10개가 1초씩 이어지고, 그 뒤에 완성 소리가 있다
  const MOVES = 10;
  const FX = {
    wood: { name: '나무 톡톡', desc: '진짜 나무 조각처럼' },
    drop: { name: '칼림바', desc: '따뜻하고 동그란 소리' },
    xylo: { name: '실로폰', desc: '통통 맑은 나무 건반' },
    bell: { name: '방울', desc: '반짝이는 종소리' },
    chip: { name: '바이올린 톡', desc: '줄을 손가락으로 퉁겨요' },
  };

  const decoder = () => new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
  async function load(file) {
    const r = await fetch(`sounds/${file}.mp3`);
    if (!r.ok) throw new Error(file);
    return decoder().decodeAudioData(await r.arrayBuffer());
  }
  // 누르자마자 소리가 나도록 조각 소리마다 실제로 시작하는 곳을 찾아 둔다
  async function loadFx(key) {
    const buffer = await load('fx-' + key), d = buffer.getChannelData(0), rate = buffer.sampleRate, at = [];
    for (let n = 0; n <= MOVES; n++) {
      let i = Math.max(0, Math.round((n - 0.01) * rate));
      const end = i + rate / 2;
      while (i < end && Math.abs(d[i]) < 0.03) i++;
      at.push(Math.max(0, i / rate - 0.004));
    }
    return { buffer, at };
  }
  const fxs = {};
  const getFx = key => fxs[key] ||= loadFx(key).then(f => (fxs[key].ready = f), () => { delete fxs[key]; });

  let ctx = null, music = 'off', playing = 'off', src = null, bus = null, turn = 0, count = 0, wanted = false;
  const VOL = 0.6, FX_VOL = 0.7;
  function open() {
    try {
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
    } catch { ctx = null; }
    return ctx;
  }
  function stop() {
    if (src) { const s = src; bus.gain.cancelScheduledValues(0); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.12); s.stop(ctx.currentTime + 0.7); }
    src = bus = null; playing = 'off';
  }
  async function sync() {
    if (music === playing) return;
    const me = ++turn;
    if (src) stop();
    playing = 'off';
    if (!SONGS[music] || !open()) return;
    playing = music;
    try {
      const buffer = await load(music);
      if (me !== turn) return;
      src = ctx.createBufferSource(); bus = ctx.createGain();
      src.buffer = buffer; src.loop = true; src.loopStart = PAD; src.loopEnd = PAD + SONGS[music].len;
      bus.gain.setValueAtTime(0, ctx.currentTime); bus.gain.linearRampToValueAtTime(VOL, ctx.currentTime + 0.8);
      src.connect(bus).connect(ctx.destination); src.start(0, PAD);
    } catch { if (me === turn) playing = 'off'; }   // 받지 못했으면 다음에 누를 때 다시 해 본다
  }
  // 휴대폰은 화면을 한 번 만져야 소리를 낼 수 있다
  for (const e of ['click', 'touchend', 'keydown']) addEventListener(e, () => { wanted = true; if (ctx || music !== 'off') open(); sync(); }, true);
  // 다른 앱으로 나가거나 화면을 끄면 멈추고, 돌아오면 이어진다
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else open(); });

  return {
    SONGS, FX, PAD, load, getFx,
    setMusic(key) { music = SONGS[key] ? key : 'off'; if (wanted || music === 'off') sync(); },
    setFx(key) { if (FX[key]) getFx(key); },   // 미리 받아 둔다
    async fx(key, done) {
      if (!FX[key] || !open()) return;
      const asked = Date.now(), n = done ? MOVES : count++ % MOVES;
      if (done) count = 0;
      const f = getFx(key).ready || await getFx(key);
      if (!f || Date.now() - asked > 600) return;   // 너무 늦은 소리는 내지 않는다
      const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
      s.buffer = f.buffer; g.gain.value = FX_VOL;
      s.connect(g).connect(ctx.destination); s.start(0, f.at[n], done ? 3 : n + 0.98 - f.at[n]);
      if (done && bus) { bus.gain.cancelScheduledValues(0); bus.gain.setTargetAtTime(VOL * 0.25, t, 0.05); bus.gain.setTargetAtTime(VOL, t + 1.8, 0.4); }
    },
    state: () => ({ ctx: ctx && ctx.state, playing: src ? playing : 'off' }),
  };
})();
