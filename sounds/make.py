#!/usr/bin/env python3
"""배경음악과 효과음을 만든다. 곡은 모두 이 앱을 위해 새로 썼다.

필요한 것: pip install mido numpy / apt install fluidsynth musescore-general-soundfont ffmpeg
쓰는 법:   python3 sounds/make.py [곡이나 효과음 이름 ...]

되풀이할 때 끊기지 않게 세 바퀴를 연주하고 가운데 바퀴만 쓴다. 파일 앞뒤에는 여유(PAD초)를 둔다.
"""
import concurrent.futures, json, os, random, re, subprocess, sys, tempfile
import mido
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = '/usr/share/sounds/sf3/MuseScore_General.sf3'
RATE, PAD, TPB = 44100, 0.25, 480
SEMI = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
KIND = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10], 'm6': [0, 3, 7, 9], '6': [0, 4, 7, 9],
        'm9': [0, 3, 10, 14], 'maj9': [0, 4, 11, 14], '9': [0, 4, 10, 14], '7sus': [0, 5, 7, 10], '5': [0, 7]}


def pitch(s):
    m = re.fullmatch(r'([A-G])([#b]?)(-?\d)', s)
    return 12 * (int(m[3]) + 1) + SEMI[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]]


def chord(name):
    """'Am7/G' -> (낮은 음, 화음의 음들) 모두 0~11"""
    name, _, low = name.partition('/')
    m = re.fullmatch(r'([A-G])([#b]?)(.*)', name)
    root = (SEMI[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]]) % 12
    return (pitch(low + '0') % 12 if low else root), [(root + k) % 12 for k in KIND[m[3]]]


def line(text):
    """'C5:1 R:.5' -> [(시작, 길이, 음)]. |는 마디 구분일 뿐이다"""
    at, out = 0.0, []
    for w in text.replace('|', ' ').split():
        n, d = w.split(':')
        if n != 'R': out.append((at, float(d), pitch(n.lstrip('~')), n[0] == '~'))
        at += float(d)
    return out, at


class Band:
    """악기마다 음을 모아 미디로 바꾼다. 사람이 치듯 시각과 세기를 조금씩 흔든다"""
    def __init__(self, bpm, chords, bar=4, swing=0.5, seed=1):
        self.bpm, self.bar, self.swing, self.r, self.tracks = bpm, bar, swing, random.Random(seed), []
        self.chords = [c.split() for c in chords.split('|')]
        self.beats = len(self.chords) * bar

    def part(self, prog, vol=90, pan=64, rev=45, drum=False, bank=0):
        t = dict(prog=prog, vol=vol, pan=pan, rev=rev, drum=drum, bank=bank, notes=[], bends=[])
        self.tracks.append(t); return t

    def add(self, t, at, d, n, v, loose=0.010):
        k = at % 1
        if self.swing != 0.5 and abs(k - 0.5) < 0.01: at += self.swing - 0.5; d = max(0.1, d - (self.swing - 0.5))
        t['notes'].append((at + self.r.gauss(0, loose) * self.bpm / 60, d, n, max(8, min(120, int(v + self.r.gauss(0, 4))))))

    def slots(self):
        for b, cs in enumerate(self.chords):
            for i, c in enumerate(cs): yield b, b * self.bar + i * self.bar / len(cs), self.bar / len(cs), *chord(c)

    def voicings(self, lo, hi, size=4):
        """앞 화음과 가장 가까운 자리로 옮겨 가는 화음"""
        mid, prev = (lo + hi) / 2, None
        for b, at, d, low, pcs in self.slots():
            best = None
            for s in range(lo, hi):
                v, n = [], s
                while len(v) < min(size, len(pcs)) and n <= hi + 2:
                    if n % 12 in pcs and n % 12 not in [x % 12 for x in v]: v.append(n)
                    n += 1
                if len(v) < min(size, len(pcs)): continue
                cost = abs(sum(v) / len(v) - mid) * 0.5 + (sum(abs(a - p) for a, p in zip(v, prev)) if prev else 0) + sum(40 for a, z in zip(v, v[1:]) if z - a < 2)
                if best is None or cost < best[0]: best = (cost, v)
            prev = best[1]
            yield b, at, d, low, prev

    def sing(self, t, text, at=0, v=78, up=0, legato=0.96, accent=7, vib=False):
        notes, length = line(text)
        for i, (s, d, n, grace) in enumerate(notes):
            arch = 6 * np.sin(np.pi * ((s / self.bar) % 4) / 4)        # 네 마디마다 커졌다 작아진다
            a = accent if s % self.bar == 0 else (accent / 2 if s % 1 == 0 else -accent / 2)
            if grace: self.add(t, at + s - 0.09, 0.1, n + up + 2, v - 14, 0.003)     # 꾸밈음
            self.add(t, at + s, d * legato, n + up, v + arch + a, 0.007)
            if vib and d >= 1: t['bends'].append((at + s, d))
        return length

    def midi(self, path, loops=3):
        f = mido.MidiFile(ticks_per_beat=TPB); head = mido.MidiTrack(); f.tracks.append(head)
        head.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(self.bpm)))
        free = [c for c in range(16) if c != 9]
        for t in self.tracks:
            ch = 9 if t['drum'] else free.pop(0); ev = []
            for k in range(loops):
                off = k * self.beats + 1
                for at, d, n, v in t['notes']:
                    ev += [(at + off, 1, mido.Message('note_on', channel=ch, note=n, velocity=v)), (at + off + max(d, 0.05), 0, mido.Message('note_off', channel=ch, note=n))]
                for at, d in t['bends']:
                    steps = int(d * 16)
                    for i in range(steps + 1):
                        x = i / 16; depth = min(1, max(0, (x - 0.35) / 0.5)) * 750
                        ev.append((at + off + x * 0.98, 0, mido.Message('pitchwheel', channel=ch, pitch=int(depth * np.sin(2 * np.pi * 5.2 * x * 60 / self.bpm)) if i < steps else 0)))
            ev.sort(key=lambda e: (e[0], e[1]))
            tr = mido.MidiTrack(); f.tracks.append(tr)
            for cc, val in ((0, t['bank']), (7, t['vol']), (10, t['pan']), (91, t['rev']), (93, 0)): tr.append(mido.Message('control_change', channel=ch, control=cc, value=val))
            tr.append(mido.Message('program_change', channel=ch, program=t['prog'])); last = 0
            for at, _, m in ev:
                now = max(last, round(at * TPB)); tr.append(m.copy(time=now - last)); last = now
        f.save(path)


# ---------- 반주 ----------
def bass(b, t, style, v=80, lo=28):
    s = list(b.slots())
    for i, (_, at, d, low, pcs) in enumerate(s):
        root = lo + (low - lo) % 12; nxt = lo + (s[(i + 1) % len(s)][3] - lo) % 12
        fifth = root + 7 if root + 7 < lo + 15 else root - 5
        if style == 'two':
            b.add(t, at, 0.9 if d >= 2 else d * 0.9, root, v)
            if d >= 4: b.add(t, at + 2, 1.3, fifth, v - 6); b.add(t, at + 3.5, 0.45, nxt + (1 if nxt < fifth else -1), v - 12)
        elif style == 'ballad':
            b.add(t, at, d * 0.7, root, v)
            if d >= 4: b.add(t, at + 2.5, 1.3, fifth, v - 10)
        elif style == 'waltz': b.add(t, at, 2.6, root, v)
        elif style == 'rock':
            for k in range(int(d * 2)):
                n = root + 12 if k % 4 == 3 else root
                if k % 8 == 7: n = nxt + (2 if nxt < root else -2)
                b.add(t, at + k / 2, 0.42 if k % 2 else 0.34, n, v + (6 if k % 4 == 0 else -4), 0.005)


def drums(b, t, pat, fill=8, every=1):
    """pat: [(악기, 박, 세기)] 한 마디 무늬. fill마디마다 끝에 조금 채운다"""
    n = len(b.chords)
    for bar in range(n):
        for inst, at, v in pat:
            if b.r.random() < 0.04 and v < 40: continue
            b.add(t, bar * b.bar + at, 0.2, inst, v, 0.005)
        if fill and bar % fill == fill - 1:
            for k, (inst, v) in enumerate(((38, 34), (38, 44), (45, 50), (43, 56))): b.add(t, (bar + 1) * b.bar - 1 + k * 0.25, 0.2, inst, v * fill_gain(t), 0.004)
        if fill and bar % fill == 0: b.add(t, bar * b.bar, 1.5, 49 if fill_gain(t) > 0.9 else 59, 46 * fill_gain(t))


fill_gain = lambda t: 1.1 if t['prog'] == 0 else 0.75


# ---------- 곡 ----------
def walk():
    A = 'C6 | Am7 | Dm7 | G7 | Em7 | A7 | Dm7 G7 | C6'
    b = Band(104, ' | '.join([A, A, 'F6 | Em7 | Dm7 G7 | C6 | F6 | Em7 A7 | Dm7 | G7sus G7', A]), swing=0.6, seed=3)
    gt, pn, fl, cl, st = b.part(24, 84, 44, 40), b.part(0, 104, 84, 45), b.part(73, 82, 66, 55), b.part(71, 84, 54, 55), b.part(48, 58, 64, 70)
    bs, dr = b.part(32, 82, 62, 25), b.part(40, 104, 64, 35, drum=True)
    for bar, at, d, low, v in b.voicings(52, 69):
        for k, x in enumerate((0, 1, 1.5, 2.5, 3) if d == 4 else (0, 1, 1.5)):
            for i, n in enumerate(v if k else v[:1] + v[2:]): b.add(gt, at + x + i * 0.018, 0.55 if k else 0.9, n, 58 + (6 if x in (1, 3) else 0) - i * 2, 0.005)
    for bar, at, d, low, v in b.voicings(60, 77, 3):
        if bar >= 8: [b.add(st, at, d * 1.02, n, 46 if bar < 16 else 56) for n in v]
        if 8 <= bar < 16 or bar >= 24:
            for x in (1.5, 3.5) if d == 4 else (1.5,): [b.add(pn, at + x, 0.35, n, 50) for n in v]
    bass(b, bs, 'two', 84)
    drums(b, dr, [(36, 0, 50), (36, 2, 42), (38, 1, 40), (38, 3, 44), (42, 0, 30), (42, .5, 22), (42, 1, 36), (42, 1.5, 22), (42, 2, 30), (42, 2.5, 24), (42, 3, 36), (42, 3.5, 24), (82, .5, 30), (82, 1.5, 30), (82, 2.5, 30), (82, 3.5, 30)])
    a1 = 'G4:.5 C5:.5 E5:1.5 D5:.5 C5:1 | E5:1 C5:.5 A4:2.5 | A4:.5 C5:.5 F5:1.5 E5:.5 D5:1 | D5:1 B4:.5 G4:2 R:.5 | G4:.5 B4:.5 G5:1.5 E5:.5 B4:1 | C#5:1 E5:.5 A5:2 R:.5 |'
    b.sing(fl, a1 + 'A5:.5 G5:.5 F5:1 D5:.5 F5:.5 B4:1 | C5:2.5 R:1.5', 0, 80, vib=True)
    b.sing(cl, a1 + 'A5:.5 G5:.5 F5:1 E5:.5 D5:.5 B4:1 | C5:3 R:1', 32, 72)
    b.sing(fl, 'R:4 | R:2 B5:.5 D6:.5 E6:1 | R:4 | R:1 D6:.5 B5:.5 G5:1.5 R:.5 | R:4 | R:2 E6:.5 C#6:.5 A5:1 | R:4 | R:1 E6:.5 G6:.5 E6:1 R:1', 32, 58)
    b.sing(pn, 'A5:2 G5:1 E5:1 | G5:1.5 E5:.5 B4:2 | F5:1 E5:.5 D5:.5 F5:1 D5:1 | E5:3 R:1 | A5:2 C6:1 A5:1 | G5:1.5 B5:.5 A5:1 E5:1 | F5:1 A5:1 G5:.5 F5:.5 E5:1 | D5:2.5 R:1.5', 64, 80)
    b.sing(fl, 'R:4 | R:4 | R:4 | R:1 G5:.5 B5:.5 E6:2 | R:4 | R:4 | R:4 | R:2 D6:.5 B5:.5 G5:1', 64, 60)
    b.sing(fl, a1 + 'A5:.5 G5:.5 F5:1 D5:.5 F5:.5 B4:1 | C5:2 E5:.5 G5:1 R:.5', 96, 82, vib=True); b.sing(pn, a1 + 'A5:.5 G5:.5 F5:1 D5:.5 F5:.5 B4:1 | C5:4', 96, 52, 12)
    b.sing(cl, 'E4:2 G4:2 | C5:4 | F4:2 A4:2 | B4:4 | B4:2 G4:2 | C#5:4 | C5:2 B4:2 | E4:3 R:1', 96, 54)
    return b


def box():
    A = 'D | A/C# | Bm7 | F#m7 | G | D/F# | Em7 | A7sus A7 A7'
    b = Band(88, f'{A} | D | A/C# | Bm7 | F#m7 | G | A7 | D | D | G | A | F#m7 | Bm7 | Em7 | A7 | D | D7 | G | A | F#m7 | Bm7 | Em7 | A7 | D | A7', bar=3, seed=5)
    mb, ce, hp, st, vc = b.part(10, 124, 66, 60), b.part(8, 72, 78, 60), b.part(46, 66, 46, 60), b.part(48, 50, 64, 75), b.part(42, 56, 56, 60)
    for bar, at, d, low, v in b.voicings(57, 74):
        seq = (v[0] - 12, v[0], v[1], v[2], v[-1], v[1]) if d == 3 else (v[0], v[-1])
        for i, n in enumerate(seq): b.add(hp, at + i * 0.5, min(1.4, d - i * 0.5), n, 54 - (i % 2) * 6, 0.012)
    for bar, at, d, low, v in b.voicings(55, 72, 3): [b.add(st, at, d * 1.03, n, 44 if bar < 16 else 56) for n in v]
    for bar, at, d, low, pcs in b.slots():
        b.add(vc, at, d * 1.0, 38 + (low - 38) % 12, 52)
    a = 'F#5:2 A5:1 | E5:2 A5:1 | D5:2 F#5:1 | C#5:3 | B4:1 D5:1 G5:1 | F#5:2 D5:1 |'
    tune = a + 'E5:1 F#5:1 G5:1 | E5:3 | F#5:2 A5:1 | E5:2 A5:1 | D5:2 F#5:1 | C#5:2 A4:1 | B4:1 D5:1 G5:1 | F#5:1 E5:1 C#5:1 | D5:3 | R:3 |'
    b.sing(mb, tune, 0, 84, 12, legato=1.15)
    mid = 'B5:2 A5:1 | C#6:2 A5:1 | A5:2 F#5:1 | D5:3 | G5:1 F#5:1 E5:1 | G5:1 E5:1 C#5:1 | D5:1 F#5:1 A5:1 | A5:3 | B5:2 D6:1 | C#6:2 A5:1 | A5:2 F#5:1 | B5:2 F#5:1 | G5:1 A5:1 B5:1 | A5:1 G5:1 E5:1 | D5:3 | R:3'
    b.sing(mb, mid, 48, 86, 12, legato=1.15)
    b.sing(ce, 'R:3 | R:1 C#6:1 E6:1 | R:3 | R:1 A5:1 C#6:1 | R:3 | R:1 A5:1 D6:1 | R:3 | R:1 C#6:1 E6:1 | R:3 | R:1 C#6:1 E6:1 | R:3 | R:1 A5:1 C#6:1 | R:3 | R:3 | R:1 F#5:1 A5:1 | D6:3', 0, 52, legato=1.1)
    b.sing(b.part(40, 46, 72, 65), mid, 48, 62, 0, 1.0, vib=True)
    return b


def hop():
    A = 'F | F | Bb | C7 | F | Dm7 | Gm7 C7 | F'
    b = Band(118, ' | '.join([A, A, 'Bb | C7 | Am7 | Dm7 | Gm7 | C7 | F | C7', A]), swing=0.58, seed=7)
    ma, pz, cl, fg, gl = b.part(12, 96, 70, 40), b.part(45, 116, 44, 45), b.part(71, 76, 58, 50), b.part(70, 84, 62, 35), b.part(9, 62, 84, 55)
    bs, dr = b.part(32, 80, 64, 25), b.part(0, 104, 64, 35, drum=True)
    for bar, at, d, low, v in b.voicings(57, 74, 3):
        for x in np.arange(1, d, 2):
            [b.add(pz, at + x, 0.3, n, 66) for n in v]
            if bar % 2: [b.add(pz, at + x + .5, 0.25, n, 52) for n in v[1:]]
    for i, (bar, at, d, low, pcs) in enumerate(b.slots()):
        root = 41 + (low - 41) % 12
        for k, x in enumerate(np.arange(0, d, 2)): b.add(fg, at + x, 0.55, root - (5 if k % 2 else 0), 70)
    bass(b, bs, 'two', 74)
    drums(b, dr, [(36, 0, 52), (36, 2, 46), (37, 1, 36), (37, 3, 40), (76, .5, 30), (77, 1.5, 28), (76, 2.5, 30), (77, 3.5, 32), (82, 0, 24), (82, .5, 20), (82, 1, 30), (82, 1.5, 20), (82, 2, 24), (82, 2.5, 20), (82, 3, 30), (82, 3.5, 20)])
    a = '''C5:.5 F5:.5 A5:.5 F5:.5 C5:.5 F5:.5 A5:1 | C6:.5 A5:.5 F5:.5 A5:.5 G5:.5 F5:.5 C5:1 | D5:.5 F5:.5 Bb5:.5 F5:.5 D5:.5 F5:.5 Bb5:1 | A5:.5 G5:.5 E5:.5 G5:.5 C5:1 R:1
         | C5:.5 F5:.5 A5:.5 F5:.5 C5:.5 F5:.5 A5:1 | D6:.5 C6:.5 A5:.5 F5:.5 A5:.5 F5:.5 D5:1 | G5:.5 Bb5:.5 A5:.5 G5:.5 E5:.5 G5:.5 Bb5:.5 E5:.5 | F5:1 C5:.5 C5:.5 F5:1 R:1'''
    b.sing(ma, a, 0, 84, legato=0.7); b.sing(ma, a, 32, 84, legato=0.7); b.sing(ma, a, 96, 88, legato=0.7)
    b.sing(gl, a, 32, 58, 12, 0.7); b.sing(gl, a, 96, 58, 12, 0.7)
    b.sing(cl, 'R:4 | R:4 | R:4 | R:2 E5:.5 G5:.5 Bb5:1 | A5:2 R:2 | R:4 | R:4 | R:2 C5:.5 F5:.5 A5:1', 0, 66)
    b.sing(cl, 'A4:3 C5:1 | C5:4 | D5:3 F5:1 | E5:3 R:1 | A4:3 C5:1 | F5:4 | D5:2 E5:2 | F5:3 R:1', 32, 62, vib=True)
    b.sing(cl, 'D5:1.5 F5:.5 Bb5:2 | C6:1 Bb5:.5 G5:.5 E5:2 | E5:.5 A5:.5 C6:1 A5:1 G5:1 | F5:1.5 E5:.5 D5:2 | G5:1 A5:.5 Bb5:.5 D6:2 | C6:1 Bb5:1 G5:1 E5:1 | F5:1 A5:1 C6:2 | C6:.5 Bb5:.5 G5:.5 E5:.5 C5:1 R:1', 64, 80, vib=True)
    for bar, at, d, low, v in b.voicings(65, 82, 3):
        if 16 <= bar < 24: [b.add(ma, at + i * .5, 0.3, v[(0, 1, 2, 1, 0, 1, 2, 1)[i]], 54) for i in range(int(d * 2))]
    return b


def night():
    A = 'Fmaj9 | Em7 A7 | Dm7 | Cm7 F7 | Bbmaj7 | Am7 Dm7 |'
    b = Band(70, f'{A} Gm7 | C7sus C7 | {A} Gm7 C7 | Fmaj9 | Bbmaj7 | Bbm6 | Am7 | D7 | Gm7 | C7sus C7 | Fmaj9 | Gm7 C7', swing=0.58, seed=9)
    ep, pn, pad, vc, bs, dr = b.part(4, 64, 48, 60), b.part(0, 116, 68, 60), b.part(48, 50, 64, 80), b.part(42, 56, 58, 65), b.part(32, 84, 64, 30), b.part(40, 100, 64, 45, drum=True)
    for bar, at, d, low, v in b.voicings(53, 70):
        for k, x in enumerate((0, 1.5, 2.5) if d == 4 else (0,)):
            for i, n in enumerate(v): b.add(ep, at + x + i * 0.02, (1.4, 0.9, 1.4)[k] if d == 4 else 1.8, n, (54, 42, 46)[k])
        [b.add(pad, at, d * 1.03, n, 40 if bar < 8 else 50) for n in v[-3:]]
    bass(b, bs, 'ballad', 74)
    drums(b, dr, [(36, 0, 40), (36, 2.5, 30), (38, 1, 30), (38, 3, 32), (42, 0, 20), (42, .5, 14), (42, 1, 24), (42, 1.5, 14), (42, 2, 20), (42, 2.5, 14), (42, 3, 24), (42, 3.5, 16)], fill=0)
    a = 'A4:1 C5:.5 E5:1.5 C5:1 | D5:1.5 B4:.5 C#5:2 | F5:1.5 E5:.5 D5:1 A4:1 | Bb4:1 C5:.5 Eb5:.5 A4:2 | D5:1.5 F5:.5 A5:2 | G5:1 E5:1 F5:1 D5:1 |'
    b.sing(pn, a + 'Bb4:1 D5:.5 F5:.5 A5:2 | G5:2 E5:1.5 R:.5', 0, 66, legato=1.15)
    b.sing(pn, a + 'A5:1 G5:.5 F5:.5 E5:1 D5:1 | C5:3 R:1', 32, 72, legato=1.15)
    b.sing(vc, 'C4:4 | B3:2 C#4:2 | A3:4 | G3:2 A3:2 | F3:4 | E3:2 F3:2 | Bb3:2 C4:2 | A3:4', 32, 58, vib=True)
    b.sing(pn, 'D5:1 F5:1 A5:2 | G5:1.5 F5:.5 Db5:2 | E5:1.5 G5:.5 C5:2 | F#5:1.5 A5:.5 C6:2 | Bb5:1.5 A5:.5 G5:1 D5:1 | F5:1 G5:1 Bb5:1 G5:1 | A5:3 R:1 | G5:1 F5:1 E5:1.5 R:.5', 64, 76, legato=1.15)
    b.sing(vc, 'F3:4 | G3:2 Db4:2 | C4:4 | A3:2 F#3:2 | Bb3:4 | C4:2 Bb3:2 | A3:4 | Bb3:2 C4:2', 64, 60, vib=True)
    return b


def eolssu():
    b = Band(63 * 3, ' | '.join(['G5'] * 20), bar=12, seed=11)       # 한 박 = 굿거리의 작은 박
    koto, dae, hae, low, st = b.part(107, 108, 46, 45), b.part(77, 76, 74, 60), b.part(110, 78, 60, 55), b.part(42, 64, 64, 60), b.part(48, 50, 64, 75)
    buk, deok = b.part(116, 112, 60, 40), b.part(0, 124, 72, 35, drum=True)
    for bar in range(20):
        o = bar * 12
        for x, v in ((0, 84), (3, 58), (6, 72), (9, 60)): b.add(buk, o + x, 1.2, 50, v, 0.012)
        hits = [(0, 62), (2, 40), (2.5, 50), (5, 36), (5.33, 30), (5.66, 34), (8, 44), (8.5, 52), (11, 38), (11.33, 32), (11.66, 40)]
        if bar % 4 == 3: hits = [(0, 62), (2, 46), (3, 50), (4, 40), (5, 48), (6, 60), (7, 40), (8, 52), (9, 58), (10, 48), (11, 60)]
        for x, v in hits: b.add(deok, o + x, 0.2, 60 if x % 3 else 62, v * 1.35, 0.006); b.add(deok, o + x, 0.2, 37, v * 0.5, 0.004)
        b.add(low, o, 11.5, (43, 43, 38, 43)[bar % 4], 44)
        if bar >= 8: [b.add(st, o, 12.2, n, 46) for n in (55, 62, 67)]
    a = '''~G4:3 A4:3 C5:2 D5:1 C5:3 | ~D5:3 E5:2 D5:1 C5:2 A4:1 G4:3 | ~C5:3 D5:2 E5:1 G5:2 E5:1 D5:3 | C5:2 A4:1 C5:2 A4:1 ~G4:5 R:1 |'''
    c = '''~G5:3 G5:2 E5:1 D5:2 E5:1 G5:3 | ~A5:2 G5:1 E5:2 D5:1 E5:5 R:1 | ~D5:2 E5:1 D5:2 C5:1 A4:2 C5:1 D5:3 | E5:2 D5:1 C5:2 A4:1 ~G4:5 R:1 |'''
    e = '''~C5:3 D5:2 E5:1 G5:2 E5:1 D5:3 | ~D5:3 E5:2 D5:1 C5:2 A4:1 G4:3 | ~D5:2 E5:1 D5:2 C5:1 A4:2 C5:1 D5:3 | C5:2 A4:1 G4:2 A4:1 ~G4:5 R:1 |'''
    for k, (tune, who) in enumerate(((a, 'k'), (a, 'kd'), (c, 'dk'), (e, 'kdh'), (a, 'kdh'))):
        o = k * 48
        b.sing(koto, tune, o, 84, legato=1.5)
        for s, d, n, g in line(tune)[0]:                           # 가야금 왼손: 아래 옥타브
            if s % 6 == 0: b.add(koto, o + s, 3, n - 12, 56)
            elif d >= 3: b.add(koto, o + s + 1.5, 1.2, n - 12, 46)
        if 'd' in who: b.sing(dae, tune, o + 0.06, 80, 12 if k == 1 else 0, vib=True)
        if 'h' in who: b.sing(hae, tune, o + 0.1, 54, 0, vib=True)
    return b


def arcade():
    A = 'Am7 | F | C | G | Am7 | F | G | C E7'
    b = Band(128, ' | '.join([A, A, 'F | G | Em7 | Am7 | F | G | C | E7', A]), seed=13)
    ld, vb, gt, br, st, org = b.part(80, 62, 66, 50), b.part(11, 112, 72, 50), b.part(27, 66, 36, 35), b.part(61, 74, 64, 50), b.part(48, 62, 60, 65), b.part(4, 66, 88, 45)
    bs, dr = b.part(33, 70, 64, 15), b.part(0, 102, 64, 30, drum=True)
    for bar, at, d, low, v in b.voicings(55, 72):
        for x, n0 in ((0, .3), (.75, .2), (1.5, .3), (2.5, .25), (3.25, .2)):
            if x < d: [b.add(gt, at + x + i * .008, n0, n, 64 - 4 * (x % 1 > 0)) for i, n in enumerate(v)]
        for x in (.5, 2): x < d and [b.add(org, at + x, .8, n, 50) for n in v]
    for bar, at, d, low, v in b.voicings(62, 79, 3):
        if bar >= 8: [b.add(st, at, d, n, 58) for n in v]
        if bar % 4 == 3 and bar < 16: [b.add(br, at + x, .3, n, 74) for n in v for x in ((2.5, 3) if d == 4 else ())]
    bass(b, bs, 'rock', 84)
    drums(b, dr, [(36, 0, 84), (36, 1.5, 58), (36, 2, 72), (38, 1, 76), (38, 3, 80), (38, 2.75, 26)] + [(42, x / 2, 44 if x % 2 == 0 else 32) for x in range(7)] + [(46, 3.5, 36)])
    a = '''A4:.5 C5:.5 E5:1 D5:.5 C5:.5 E5:1 | A5:1.5 G5:.5 E5:1 C5:1 | G5:1 E5:.5 C5:.5 D5:.5 E5:1.5 | D5:2 B4:1 G4:1 | A4:.5 C5:.5 E5:1 D5:.5 C5:.5 E5:1 | A5:1.5 C6:.5 A5:1 F5:1 | G5:.5 A5:.5 B5:1 D6:1 B5:1 | C6:2 B5:1 G#5:1'''
    m = '''C6:1.5 A5:.5 F5:1 A5:1 | B5:1.5 G5:.5 D5:1 G5:1 | B5:.5 G5:.5 E5:1 G5:1 B5:1 | A5:1.5 E5:.5 C5:2 | A5:.5 C6:.5 A5:.5 F5:.5 A5:1 C6:1 | B5:.5 D6:.5 B5:.5 G5:.5 B5:1 D6:1 | E6:1.5 D6:.5 C6:2 | B5:2 G#5:1 E5:1'''
    for k in (0, 1, 3): b.sing(vb, a, k * 32, 86, legato=.9); b.sing(ld, a, k * 32, 62, legato=.8)
    b.sing(br, m, 64, 80, legato=.88); b.sing(vb, m, 64, 66, 0, .9); b.sing(ld, m, 64, 46, legato=.8)
    b.sing(br, 'C4:4 | A3:4 | G4:4 | G4:2 B3:2 | C4:4 | A3:4 | D4:4 | E4:2 E4:2', 96, 62, 12)
    return b


SONGS = dict(walk=walk, box=box, hop=hop, night=night, eolssu=eolssu, arcade=arcade)


# ---------- 소리 내기 ----------
def play(mid, room=(0.55, 0.35, 0.6)):
    wav = mid[:-3] + 'wav'
    opts = ['synth.reverb.room-size=%g' % room[0], 'synth.reverb.damp=%g' % room[1], 'synth.reverb.level=%g' % room[2], 'synth.reverb.width=1', 'synth.chorus.active=0', 'synth.polyphony=512']
    subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', str(RATE), '-O', 'float', '-T', 'wav', '-F', wav] + sum((['-o', o] for o in opts), []) + [FONT, mid], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return wav


def read(path, extra=()):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, *extra, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], check=True, stdout=subprocess.PIPE).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)


def write(x, path, kbps, ch=2):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-i', '-', '-ac', str(ch), '-map_metadata', '-1', '-b:a', f'{kbps}k', path], check=True, input=x.astype(np.float32).tobytes())


def loud(x):
    """들리는 크기(LUFS)"""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.astype(np.float32).tobytes(), stderr=subprocess.PIPE)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode())[-1])


def song(key):
    with tempfile.TemporaryDirectory() as d:
        b = SONGS[key](); b.midi(f'{d}/a.mid')
        x = read(play(f'{d}/a.mid'), ['-af', 'highpass=f=38,equalizer=f=280:t=q:w=1:g=-1.5,highshelf=f=7000:g=1.5,acompressor=threshold=0.12:ratio=2:attack=25:release=250:makeup=1'])
    size = round(b.beats * 60 / b.bpm * RATE); start = round(60 / b.bpm * RATE) + size; pad = round(PAD * RATE)
    y, w = x[start:start + size].copy(), round(0.12 * RATE)
    k = np.linspace(0, 1, w)[:, None]
    y[-w:] = y[-w:] * (1 - k) + x[start - w:start] * k       # 끝을 '첫 음 바로 앞'의 소리로 바꿔 가서 처음과 꼭 이어지게 한다
    y = np.concatenate([y[-pad:], y, y[:pad]])
    y = y * 10 ** ((-17 - loud(y)) / 20)
    y = np.where(np.abs(y) > 0.7, np.sign(y) * (0.7 + 0.25 * np.tanh((np.abs(y) - 0.7) / 0.25)), y)     # 튀는 곳만 부드럽게 눌러 준다
    write(y, f'{HERE}/{key}.mp3', 112)
    return key, round(size / RATE, 6)


# ---------- 효과음 ----------
STEPS = [60, 62, 64, 67, 69, 72, 69, 67, 64, 62]      # 밀 때마다 한 음씩 오르내린다
SLOT, END = 1.0, 3.0                                    # 조각 소리 하나, 완성 소리의 길이(초)
FX = dict(      # 악기, 조각 소리의 높이, 세기, 완성할 때 함께 나는 악기
    wood=dict(drum=[(77, 88), (76, 66), (77, 80), (76, 74), (77, 92), (76, 62), (77, 84), (76, 70), (77, 78), (76, 68)], end=12),
    drop=dict(prog=108, up=12, v=92, end=108),
    xylo=dict(prog=12, up=12, v=96, mix=(13, 12, 40), end=12),
    bell=dict(prog=9, up=12, v=70, mix=(8, 24, 60), end=9),
    chip=dict(prog=45, up=0, v=100, mix=(24, 12, 84), end=45))


def effect(key):
    f = FX[key]; b = Band(60, 'C | C | C | C | C', bar=4)
    main = b.part(0, 110, 64, 30, drum=True) if 'drum' in f else b.part(f['prog'], 110, 64, 40)
    mix = b.part(f['mix'][0], 90, 64, 40) if 'mix' in f else None
    for i, n in enumerate(STEPS):
        if 'drum' in f: b.add(main, i * SLOT, 0.2, f['drum'][i][0], f['drum'][i][1], 0); continue
        b.add(main, i * SLOT, 0.5, n + f['up'], f['v'], 0)
        if mix: b.add(mix, i * SLOT, 0.5, n + f['mix'][1], f['mix'][2], 0)
    o = len(STEPS) * SLOT; end, harp, st = b.part(f['end'], 110, 64, 55), b.part(46, 84, 54, 60), b.part(48, 66, 64, 70)
    for i, n in enumerate((67, 72, 76, 79, 84)): b.add(end, o + i * 0.11, 0.9, n + (12 if key != 'wood' else 0), 82 + i * 5, 0)
    b.add(end, o + 0.55, 1.4, 76 + (12 if key != 'wood' else 0), 80, 0)
    for i, n in enumerate((48, 55, 60, 64, 67, 72)): b.add(harp, o + 0.5 + i * 0.03, 1.5, n, 74, 0)
    for n in (60, 64, 67, 72): b.add(st, o + 0.5, 1.0, n, 72, 0)
    with tempfile.TemporaryDirectory() as d:
        b.midi(f'{d}/a.mid', 1); x = read(play(f'{d}/a.mid', (0.35, 0.5, 0.45)))[RATE:]
    slot, n = round(SLOT * RATE), len(STEPS); out = []
    for i in range(n + 1):      # 칸마다 크기를 맞추고 끝을 부드럽게 줄인다
        s = x[i * slot:(i + 1) * slot if i < n else n * slot + round(END * RATE)].copy()
        m = len(s); s *= np.minimum(1, (m - np.arange(m)) / (m * 0.35))[:, None]
        out.append(s * (0.5 if i < n else 0.62) / np.abs(s).max())
    if 'drum' in f:
        for i in range(n): out[i] *= 0.7 + f['drum'][i][1] / 300
    write(np.concatenate(out), f'{HERE}/fx-{key}.mp3', 80, 1)
    return key, None


if __name__ == '__main__':
    want = sys.argv[1:] or [*SONGS, *FX]
    with concurrent.futures.ProcessPoolExecutor(4) as pool:
        jobs = [pool.submit(song if k in SONGS else effect, k) for k in want]
        print(json.dumps({k: s for k, s in (j.result() for j in jobs) if s}))
