// 배경음악과 효과음: 음원 파일 없이 악보를 읽어 직접 연주한다
const Sound = (() => {
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const note = n => 12 * (+n.at(-1) + 1) + SEMI[n[0]] + (n[1] === '#' ? 1 : 0);
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  let hiss = null;
  const noise = ctx => {
    if (hiss && hiss.sampleRate === ctx.sampleRate) return hiss;
    hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return hiss;
  };

  // 소리 하나: 빠르게 커졌다가 len초 동안 사라진다. to가 있으면 높낮이가 미끄러진다
  function tone(ctx, out, t, { type = 'sine', f, to, len, vol, attack = 0.005, slide = 0.06 }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + slide);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + attack + len + 0.02);
  }
  function puff(ctx, out, t, { kind, f, len, vol }) {
    const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(ctx); q.type = kind; q.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(q).connect(g).connect(out); s.start(t); s.stop(t + len + 0.02);
  }
  // 악기: (ctx, 나가는 곳, 시각, 음높이, 길이, 크기)
  const VOICE = {
    pluck: (c, o, t, m, d, v) => { tone(c, o, t, { type: 'triangle', f: hz(m), len: 0.3 + d * 0.5, vol: v }); tone(c, o, t, { f: hz(m) * 2, len: 0.15, vol: v * 0.25 }); },
    box: (c, o, t, m, d, v) => { tone(c, o, t, { f: hz(m), len: 1.5, vol: v }); tone(c, o, t, { f: hz(m) * 3, len: 0.5, vol: v * 0.18 }); tone(c, o, t, { f: hz(m) * 5.4, len: 0.12, vol: v * 0.1 }); },
    marimba: (c, o, t, m, d, v) => { tone(c, o, t, { f: hz(m), len: 0.38, vol: v }); tone(c, o, t, { f: hz(m) * 4, len: 0.06, vol: v * 0.3 }); },
    bell: (c, o, t, m, d, v) => { tone(c, o, t, { f: hz(m), len: 1.2 + d * 0.5, vol: v }); tone(c, o, t, { f: hz(m) * 2.76, len: 0.5, vol: v * 0.2 }); },
    pad: (c, o, t, m, d, v) => { for (const x of [-0.05, 0.05]) tone(c, o, t, { type: 'triangle', f: hz(m + x), len: d * 1.3, vol: v / 2, attack: d * 0.35 }); },
    bass: (c, o, t, m, d, v) => { tone(c, o, t, { type: 'triangle', f: hz(m), len: 0.45, vol: v }); },
    chip: (c, o, t, m, d, v) => { tone(c, o, t, { type: 'square', f: hz(m), len: 0.12 + d * 0.5, vol: v * 0.4 }); },
    string: (c, o, t, m, d, v) => { tone(c, o, t, { type: 'triangle', f: hz(m + 0.5), to: hz(m), len: 0.5 + d * 0.6, vol: v }); tone(c, o, t, { type: 'sawtooth', f: hz(m), len: 0.1, vol: v * 0.15 }); },
    shake: (c, o, t, m, d, v) => puff(c, o, t, { kind: 'highpass', f: 6000, len: 0.05, vol: v }),
    kung: (c, o, t, m, d, v) => tone(c, o, t, { f: 150, to: 75, len: 0.35, vol: v }),
    deok: (c, o, t, m, d, v) => { puff(c, o, t, { kind: 'bandpass', f: 1800, len: 0.07, vol: v }); tone(c, o, t, { f: 420, len: 0.06, vol: v * 0.3 }); },
    wood: (c, o, t, m, d, v) => { tone(c, o, t, { f: hz(m) * 1.5, to: hz(m), len: 0.07, vol: v, slide: 0.02, attack: 0.002 }); puff(c, o, t, { kind: 'bandpass', f: 1500, len: 0.03, vol: v * 0.7 }); },
    drop: (c, o, t, m, d, v) => tone(c, o, t, { f: hz(m), to: hz(m) * 2.4, len: 0.13, vol: v, slide: 0.1 }),
  };

  const CHORD = { C: 'C3 E4 G4 C4', G: 'G2 D4 G4 B3', F: 'F2 C4 F4 A3', Am: 'A2 C4 E4 A3', Em: 'E2 B3 E4 G4', Bm: 'B2 D4 F#4 B3', D: 'D3 D4 F#4 A3' };
  // 반주: 마디의 몇 번째 칸에 무엇을 낼지. 숫자는 화음의 음(0이 가장 낮은 음)
  // 가락: 한 칸에 음 하나. -는 이어서, .은 쉼. |는 마디
  const SONGS = {
    walk: { name: '산책', desc: '가볍고 밝은 느낌', bpm: 112, lead: 'pluck', vol: 0.5,
      back: [['bass', 0, [0, 4], 0.45], ['pluck', 1, [2, 6], 0.12], ['pluck', 2, [2, 6], 0.12], ['shake', 0, [2, 6], 0.05]],
      chords: 'C Am F G C Am F G F G Em Am F G C C',
      tune: `E5 - G5 - E5 C5 D5 E5 | C5 - E5 - A4 - - . | A4 - C5 - F5 E5 C5 A4 | D5 - - B4 D5 - - .
           | E5 - G5 - E5 C5 D5 E5 | A5 - G5 E5 C5 - - . | F5 - E5 C5 A4 - C5 - | D5 - B4 - G4 A4 B4 D5
           | C5 - A4 C5 F5 - - . | D5 - B4 D5 G5 - - . | E5 G5 B5 - G5 - E5 - | A5 - E5 - C5 - - .
           | A5 G5 F5 - C5 - F5 - | G5 F5 D5 - B4 - D5 - | E5 D5 C5 - G4 - C5 - | C5 - - - . . . .` },
    box: { name: '오르골', desc: '반짝반짝 포근한 소리', bpm: 96, lead: 'box', vol: 0.5,
      back: [['box', 3, [0], 0.22], ['box', 1, [2], 0.16], ['box', 2, [4], 0.16]],
      chords: 'G D Em Bm C G Am D G D Em Bm C D G G',
      tune: `B5 - - - D6 - | A5 - - - - - | G5 - - - B5 - | F#5 - - - - - | E5 - G5 - C6 - | B5 - - - G5 - | A5 - C6 - B5 - | A5 - - - - -
           | B5 - - - D6 - | F#6 - - - D6 - | E6 - - - B5 - | D6 - - - - - | C6 - E6 - C6 - | A5 - C6 - F#5 - | G5 - - - - - | . . . . . .` },
    hop: { name: '통통', desc: '통통 튀는 마림바', bpm: 126, lead: 'marimba', vol: 0.5,
      back: [['bass', 0, [0, 4], 0.4], ['marimba', 1, [2, 6], 0.14], ['marimba', 2, [2, 6], 0.14], ['shake', 0, [1, 3, 5, 7], 0.05]],
      chords: 'C C F C G G C C Am Em F C F G C C',
      tune: `C5 . E5 G5 . E5 C5 . | E5 . G5 A5 . G5 E5 . | F5 . A5 C6 . A5 F5 . | G5 . E5 . C5 . . .
           | D5 . G5 B5 . G5 D5 . | F5 . D5 F5 . D5 B4 . | E5 . C5 E5 . G5 . . | E5 D5 C5 . . . G4 .
           | A5 . E5 C5 . E5 A5 . | G5 . E5 B4 . E5 G5 . | F5 . C5 A4 . C5 F5 . | E5 . C5 G4 . . . .
           | A5 . F5 A5 . C6 A5 . | B5 . G5 B5 . D6 B5 . | C6 . G5 E5 . C5 . . | C5 . C5 . C5 . . .` },
    night: { name: '별밤', desc: '조용해서 집중하기 좋아요', bpm: 69, lead: 'bell', vol: 0.3,
      back: [['pad', 0, [0], 0.3, 8], ['pad', 1, [0], 0.22, 8], ['pad', 2, [0], 0.22, 8]],
      chords: 'C Em F C Am Em F G F G C C',
      tune: `G5 - - - E5 - - - | B4 - - - G5 - - - | A5 - - - C5 - - - | E5 - - - - - . . | C5 - E5 - A5 - - - | G5 - - - B4 - - -
           | C5 - F5 - A5 - - - | G5 - - - D5 - - - | A5 - - - F5 - - - | G5 - - - B5 - - - | G5 - E5 - C5 - - - | . . . . . . . .` },
    eolssu: { name: '얼쑤', desc: '장구와 가야금 느낌', bpm: 144, lead: 'string', vol: 0.45,
      back: [['kung', 0, [0, 3, 6, 9], 0.45], ['deok', 0, [0, 5, 8], 0.16]],
      chords: 'G G G G G G G G G G G G',
      tune: `G4 - - A4 - - C5 - D5 C5 - - | D5 - - E5 - D5 C5 - A4 G4 - - | C5 - - D5 - E5 G5 - E5 D5 - - | C5 - A4 C5 - A4 G4 - - - - .
           | G5 - - G5 - E5 D5 - E5 G5 - - | A5 - G5 E5 - D5 E5 - - - - . | D5 - E5 D5 - C5 A4 - C5 D5 - - | E5 - D5 C5 - A4 G4 - - - - .
           | C5 - - D5 - E5 G5 - E5 D5 - - | D5 - - E5 - D5 C5 - A4 G4 - - | D5 - E5 D5 - C5 A4 - C5 D5 - - | C5 - A4 G4 - A4 G4 - - - - .` },
    arcade: { name: '오락실', desc: '옛날 게임기 소리', bpm: 138, lead: 'chip', vol: 0.4,
      back: [['bass', 0, [0, 2, 4, 6], 0.4], ['chip', 1, [1, 5], 0.1], ['chip', 2, [3, 7], 0.1], ['shake', 0, [2, 6], 0.07]],
      chords: 'Am F C G Am F C G F G C Am F G C C',
      tune: `A4 . C5 E5 . C5 A5 . | F5 . C5 A4 . C5 F5 . | E5 . C5 G5 . E5 C5 . | D5 . B4 G4 . B4 D5 .
           | A5 . E5 C5 E5 A5 . . | A5 . F5 C5 F5 A5 . . | G5 . E5 C5 E5 G5 . . | B5 . G5 D5 G5 B5 . .
           | C6 . A5 . F5 . A5 . | B5 . G5 . D5 . G5 . | G5 . E5 . C5 D5 E5 G5 | A5 . E5 . A5 . . .
           | C6 . A5 F5 . A5 C6 . | D6 . B5 G5 . B5 D6 . | C6 . G5 E5 . G5 C6 . | C6 . . . . . . .` },
  };

  const WALK = [60, 62, 64, 67, 69, 72, 69, 67, 64, 62];   // 밀 때마다 한 음씩 오르내린다
  const FX = {
    wood: { name: '나무 톡톡', desc: '진짜 나무 조각처럼', voice: 'wood', move: () => 64, vol: 0.55, end: 'marimba' },
    drop: { name: '물방울', desc: '퐁당퐁당', voice: 'drop', move: n => 69 + [0, 3, 7][n % 3], vol: 0.35, end: 'drop' },
    xylo: { name: '실로폰', desc: '밀 때마다 음이 달라져요', voice: 'marimba', move: n => WALK[n % 10] + 12, vol: 0.45, end: 'marimba' },
    bell: { name: '방울', desc: '맑은 종소리', voice: 'box', move: n => WALK[n % 10] + 24, vol: 0.2, end: 'box' },
    chip: { name: '뿅뿅', desc: '옛날 게임기 소리', voice: 'chip', move: n => 72 + (n % 2) * 5, vol: 0.8, end: 'chip' },
  };

  function score(song) {
    const bars = song.tune.split('|').map(b => b.trim().split(/\s+/)), chords = song.chords.split(' '), step = 30 / song.bpm, list = [];
    let at = 0;
    bars.forEach((bar, n) => {
      const notes = CHORD[chords[n]].split(' ').map(note);
      for (const [voice, k, steps, vol, len = 1] of song.back) for (const s of steps) list.push([voice, (at + s) * step, notes[k], len * step, vol]);
      bar.forEach((x, s) => {
        if (x === '-' || x === '.') return;
        let d = 1; while (bar[s + d] === '-') d++;
        list.push([song.lead, (at + s) * step, note(x), d * step, song.vol]);
      });
      at += bar.length;
    });
    return { list, length: at * step };
  }
  // 한 바퀴를 미리 연주해 두고 되풀이한다. 끝에 남는 울림은 앞부분에 겹쳐서 이음매가 없게 한다
  async function render(key, rate = 44100) {
    const song = SONGS[key], { list, length } = score(song), size = Math.round(length * rate), tail = 3 * rate;
    const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, size + tail, rate);
    for (const [voice, t, m, d, v] of list) VOICE[voice](off, off.destination, t, m, d, v);
    const all = (await off.startRendering()).getChannelData(0), loop = off.createBuffer(1, size, rate), out = loop.getChannelData(0);
    out.set(all.subarray(0, size));
    for (let i = 0; i < tail; i++) out[i] += all[size + i];
    let sum = 0, peak = 0;
    for (const x of out) { sum += x * x; peak = Math.max(peak, Math.abs(x)); }
    const k = Math.min(0.09 / Math.sqrt(sum / size), 0.85 / peak);   // 곡마다 크기를 비슷하게
    for (let i = 0; i < size; i++) out[i] *= k;
    return loop;
  }

  let ctx = null, music = 'off', playing = 'off', src = null, bus = null, turn = 0, count = 0, wanted = false;
  const VOL = 0.55;
  function open() {
    try {
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
    } catch { ctx = null; }
    return ctx;
  }
  function stop() {
    if (src) { const s = src; bus.gain.cancelScheduledValues(0); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.08); s.stop(ctx.currentTime + 0.5); }
    src = bus = null; playing = 'off';
  }
  async function sync() {
    if (music === playing) return;
    const me = ++turn;
    if (src) stop();
    if (!SONGS[music] || !open()) return;
    playing = music;
    try {
      const buffer = await render(music);
      if (me !== turn) return;
      src = ctx.createBufferSource(); bus = ctx.createGain();
      src.buffer = buffer; src.loop = true;
      bus.gain.setValueAtTime(0, ctx.currentTime); bus.gain.linearRampToValueAtTime(VOL, ctx.currentTime + 0.6);
      src.connect(bus).connect(ctx.destination); src.start();
    } catch { if (me === turn) playing = 'off'; }
  }
  // 휴대폰은 화면을 한 번 만져야 소리를 낼 수 있다
  for (const e of ['click', 'touchend', 'keydown']) addEventListener(e, () => { wanted = true; if (ctx || music !== 'off') open(); sync(); }, true);
  // 다른 앱으로 나가거나 화면을 끄면 멈추고, 돌아오면 이어진다
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else open(); });

  return {
    SONGS, FX, render, VOICE,
    setMusic(key) { music = SONGS[key] ? key : 'off'; if (wanted || music === 'off') sync(); },
    fx(key, done) {
      const f = FX[key]; if (!f || !open()) return;
      const t = ctx.currentTime + 0.01;
      if (!done) return VOICE[f.voice](ctx, ctx.destination, t, f.move(count++), 0.1, f.vol);
      count = 0;
      if (bus) { bus.gain.cancelScheduledValues(0); bus.gain.setTargetAtTime(VOL * 0.25, t, 0.05); bus.gain.setTargetAtTime(VOL, t + 1.3, 0.3); }
      [72, 76, 79, 84, 79, 84].forEach((m, i) => VOICE[f.end](ctx, ctx.destination, t + i * 0.12, m, 0.2, f.vol));
    },
    state: () => ({ ctx: ctx && ctx.state, playing: src ? playing : 'off' }),
  };
})();
