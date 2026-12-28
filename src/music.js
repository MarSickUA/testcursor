// Музыка: темы записаны аккордами и нотами, играют голоса из music-synth. Ноты ставятся вперёд по часам звука, поэтому рывки картинки музыке не мешают
//   THEMES[имя] = { bpm, m: долей в такте, sw: качание восьмых (.5 ровно), form: порядок частей, loop: откуда повторять, one: сыграть один раз, go: без тишины между кругами (в бою её нет и так), S: {A: аккорды по тактам, 'Em7.A7' = пополам}, T: дорожки }
//   Часть 'A2': буква выбирает аккорды и мелодию, цифра насыщенность. Дорожка звучит, если имя части подходит под on
//   Дорожка: v голос, g громкость, pan, e посыл в эхо, rel хвост с, len длина в долях, fight: только в бою, tr сдвиг полутонов и одно из:
//     p узор по нотам аккорда: 0 бас, 1.. ступени вверх от lo, '-' пауза, '!' акцент, шаг u долей   |   h весь аккорд вокруг ноты c
//     n {A: 'A4,1 D5 E5,.5'} мелодия: нота, длина в долях (дальше та же)                           |   d {taiko: 'X..x'} барабаны, шаг u, once: только в начале части
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, pc = s => (PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12;
const midi = s => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; };
const Q = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 6: [0, 4, 7, 9], add9: [0, 2, 4, 7], sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], dim: [0, 3, 6] };
const chord = s => { const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(s), r = pc(m[1]); return { b: pc(m[3] || m[1]), n: Q[m[2]].map(i => (r + i) % 12) }; };
const words = s => s.split(/[\s|]+/).filter(Boolean);

// Главная тема: день, заставка и победа поют одно и то же, ночью она в миноре
const MAIN = 'A4,1 D5 E5,.5 F#5,1.5 | B5,1.5 A5,.5 F#5,1 D5 | G5,1.5 F#5,.5 E5,1 D5 | E5,3 A4,1 | D5,1 F#5 A5,1.5 B5,.5 | D6,1.5 B5,.5 A5,2 | G5,1 F#5 E5 C#5 | D5,3 -,1',
  MID = 'F#5,1.5 E5,.5 D5,1 F#5 | C#5,3 E5,1 | D5,1.5 E5,.5 F#5,1 G5 | A5,3 F#5,1 | G5,1.5 F#5,.5 E5,1 G5 | F#5,1.5 E5,.5 D5,1 A4 | B4,1 D5 E5 G5 | A5,2 G5,1 E5',
  LOW = 'F#3,2 A3 | B3 G3 | G3 B3 | C#4 A3 | A3 F#3 | B3 D4 | B3 C#4 | D4,3 -,1', DA = 'D G Em7 A D/F# G Em7.A7 D', DB = 'Bm F#m G D Em D/F# G A7';
// Бой поверх темы: те же аккорды и темп, но шестнадцатые, барабаны и медь
const FIGHT = [
  { v: 'stab', p: '0! - 0 0 3 - 0 0! - 0 0 2 - 3 0 -', u: .25, lo: 50, g: .62, fight: 1, pan: -.1 }, { v: 'bass', p: '0! - - 0 - - 0 -', u: .5, lo: 45, len: .9, g: .6, fight: 1 },
  { d: { taiko: 'X..x..X.x..x..x.|X..x..X.x.xxX.xx', tom: '............x.x.|..........x.x.x.', rim: '..x...x...x...x.', boom: 'X.......x.......' }, u: .25, g: .6, fight: 1 }, { v: 'horn', p: '1 - - - 3! - - - - - - - 2 - 1 -', u: .5, lo: 50, len: 1.8, g: .34, fight: 1, pan: .2, e: .1 }];
const FIGHT3 = [{ v: 'stab', p: '0! - 0 0 3 - 0! 0 - 2 0 -', u: .25, lo: 50, g: .6, fight: 1, pan: -.1 }, { v: 'bass', p: '0! - 0 - 0 -', u: .5, lo: 45, len: .8, g: .6, fight: 1 }, { d: { taiko: 'X..x..X.x.x.|X.x...X.xxx.', rim: '..x...x...x.', boom: 'X...........' }, u: .25, g: .6, fight: 1 }];

export const THEMES = {
  title: { bpm: 66, m: 4, form: ['I0', 'A0', 'B1', 'A2', 'I1', 'A1', 'B2'], loop: 0, S: { I: 'D Gmaj7 D Gmaj7', A: DA, B: DB }, T: [
    { v: 'harp', p: '0 3 4 5 6 5 4 3', u: .5, lo: 50, g: .5, e: .3, pan: -.2 }, { v: 'strings', h: 1, c: 62, g: .42, rel: 1.1 }, { v: 'piano', n: { A: MAIN, B: MID }, g: 1.1, e: .3, pan: .05, on: /A0|B1|A1/ },
    { v: 'flute', n: { A: MAIN, B: MID }, g: .5, e: .35, pan: .15, on: /A2|B2/ }, { v: 'choir', h: 1, c: 66, g: .32, rel: 1.4, on: /B|A2|I1/ }, { v: 'cello', n: { A: LOW }, g: .5, pan: -.1, on: /A[12]/ }, { v: 'bass', p: '0 - - - - - 0 -', u: .5, lo: 45, len: 3, g: .4, on: /[AB]/ },
    { v: 'glass', p: '- - - 7 - - - - - - - - 8 - - -', u: .5, lo: 62, g: 0.5, e: .4, on: /I|B/ }] },
  day: { bpm: 80, m: 4, form: ['I0', 'A0', 'A1', 'B1', 'A2', 'C0', 'B2', 'A1', 'C1'], loop: 1, S: { I: 'D Gmaj7 D Gmaj7', A: DA, B: DB, C: 'Gmaj7 D/F# Em7 D Gmaj7 D/F# Em7 A7sus4' }, T: [
    { v: 'harp', p: '0 3 4 5 6 5 4 3', u: .5, lo: 50, g: .5, e: .25, pan: -.2 }, { v: 'strings', h: 1, c: 62, g: .3, rel: .9, on: /[AB][12]|C/ }, { v: 'lute', n: { A: MAIN }, g: 1.25, e: .3, pan: .1, on: /A0/ }, { v: 'flute', n: { A: MAIN, B: MID }, g: .5, e: .3, pan: .12, on: /A1|A2|B/ },
    { v: 'cello', n: { A: LOW }, g: .45, pan: -.12, on: /A2/ }, { v: 'bell', n: { A: MAIN }, tr: 12, g: 0.34, e: .3, pan: .3, on: /A2/ }, { v: 'bass', p: '0 - - 0 - - 0 -', u: .5, lo: 45, len: 1.4, g: 0.38, on: /[AB]/ }, { v: 'glass', p: '- - - 7 - - - - - - 6 - 8 - - -', u: .5, lo: 62, g: 0.5, e: .4, on: /[CI]/ },
    { d: { frame: 'X.....x...x.....|X.....x...x...x.', shaker: '..x...x...x...x.' }, u: .25, g: 0.65, on: /[AB][12]/ }, ...FIGHT] },
  night: { bpm: 64, m: 4, form: ['C0', 'A0', 'C1', 'B1', 'A1'], loop: 1, S: { A: 'Dm Bb Gm A7sus4.A7 Dm/F Bb Gm.A7 Dm', B: 'F C Gm Dm Bb F/A Gm A7', C: 'Dm Dm/C Bbmaj7 A7sus4.A7' }, T: [
    { v: 'piano', p: '0 - 3 - 4 - 3 -', u: .5, lo: 50, g: 0.65, e: .35, pan: -.15 }, { v: 'low', h: 1, c: 53, g: 0.3, rel: 1.4 }, { v: 'strings', h: 1, c: 65, g: .22, rel: 1.4, on: /B|A1/ }, { v: 'cello', p: '0 - - -', u: 1, lo: 45, len: 3.8, g: .36, rel: .6 },
    { v: 'kalimba', n: { A: 'A4,1 D5 E5,.5 F5,1.5 | Bb5,1.5 A5,.5 F5,1 D5 | G5,1.5 F5,.5 E5,1 D5 | E5,3 A4,1 | D5,1 F5 A5,1.5 Bb5,.5 | D6,1.5 Bb5,.5 A5,2 | G5,1 F5 E5 C#5 | D5,3 -,1' }, g: 1.3, e: .5, pan: .15, on: /A/ },
    { v: 'flute', n: { B: 'A4,2 C5,1 F5 | E5,1.5 D5,.5 C5,2 | Bb4,1 D5 G5,1.5 F5,.5 | D5,4 | D5,1 F5 Bb5,1.5 A5,.5 | C6,1.5 A5,.5 F5,2 | G5,1 F5 D5 Bb4 | C#5,2 A4,1 E5' }, g: 0.48, e: .45, pan: .1, on: /B/ },
    { v: 'glass', p: '- - - - 6 - - - - - - 7 - - - -', u: .5, lo: 65, g: 0.5, e: .5, pan: .35 }, { d: { boom: 'x..x............|................' }, u: .25, g: 0.75 }, ...FIGHT] },
  // Багровая ночь: набат, сердцебиение и главная тема, сломанная в миноре
  blood: { bpm: 92, m: 4, go: 1, form: ['C0', 'A0', 'B1', 'A1'], loop: 0, S: { A: 'Dm Dm Bb A7 Dm Dm/F Eb A7', B: 'Gm Dm Eb Dm Bb Gm Edim A7', C: 'Dm Eb/D Dm Eb/D' }, T: [
    { v: 'tuba', p: '0! - - - 0 - 1 -', u: .5, lo: 50, g: .5 }, { v: 'low', h: 1, c: 51, g: .4, rel: .8 }, { v: 'bell', p: '1 - - - - - - -', u: 1, lo: 74, g: 1.1, e: .4, pan: -.2 }, { v: 'stab', p: '0 0 - 0 0 - 0 0', u: .5, lo: 50, g: .32, pan: .1 },
    { v: 'horn', n: { A: 'A3,1 D4 E4,.5 F4,1.5 | A4,2 F4,1 D4 | Bb4,1.5 A4,.5 F4,1 D4 | C#4,3 A3,1 | D4,1 F4 A4,1.5 G4,.5 | F4,2 D4 | G4,1 Bb4 G4 Eb4 | C#4,2 E4' }, g: .8, e: .2, pan: .08 }, { v: 'chant', n: { B: 'D5,3 Bb4,1 | A4,4 | Bb4,2 G4 | F4,4 | D5,2 F5 | D5 Bb4 | G4 Bb4 | A4 C#5' }, g: .55, rel: .7, e: .3 }, { v: 'violin', n: { A: 'A4,1 D5 E5,.5 F5,1.5 | A5,2 F5,1 D5 | Bb5,1.5 A5,.5 F5,1 D5 | C#5,3 A4,1 | D5,1 F5 A5,1.5 G5,.5 | F5,2 D5 | G5,1 Bb5 G5 Eb5 | C#5,2 E5' }, g: .5, e: .2, pan: -.15, on: /A1/ },
    { d: { boom: 'X..x............', taiko: '........x.....x.|........x..x..xx', rim: '....x.......x...' }, u: .25, g: .55 }, { d: { gong: 'x' }, once: 1, g: .5 }, ...FIGHT] },
  crypt: { bpm: 58, m: 4, form: ['A0', 'B1', 'A1', 'C0'], loop: 0, S: { A: 'Dm Eb/D Dm C#dim Gm/D Dm Bb A7', B: 'Bb F Gm Dm Eb Bb Gm A7', C: 'Dm Eb/D Dm Eb/D' }, T: [
    { v: 'low', h: 1, c: 50, g: 0.36, rel: 1.6 }, { v: 'organ', p: '0 - - -', u: 1, lo: 50, len: 3.9, g: .2, rel: .8 }, { v: 'harp', p: '0 - 3 - 4 - 5 -', u: .5, lo: 50, g: 0.52, e: .4, pan: -.25, on: /A1|B/ }, { v: 'choir', h: 1, c: 65, g: .22, rel: 1.6, on: /B|C/ },
    { v: 'bell', n: { A: '-,1 A5 D6,2 | -,1 Bb5 G5,2 | -,1 A5 F5,2 | E5,3 -,1 | -,1 D6 Bb5,2 | A5,1 F5 D5,2 | -,1 F5 Bb5 A5 | C#5,1 E5 A5,2' }, g: 1.2, e: .55, pan: .2 }, { v: 'cello', n: { B: 'D4,3 F4,1 | C4,3 A3,1 | Bb3,2 D4 | A3,4 | G3,2 Bb3 | D4 F4 | G4,1.5 F4,.5 D4,1 Bb3 | C#4,2 E4' }, g: 0.66, e: .3, pan: -.05 },
    { d: { boom: 'x...............|................' }, u: .25, g: 0.85 }, { d: { gong: 'x' }, once: 1, g: .4, on: /B|C/ }, { d: { bone: '......x.........|..............x.|................|...x............' }, u: .25, g: 0.9 }, ...FIGHT] },
  ash: { bpm: 84, m: 4, form: ['C0', 'A0', 'A1', 'B1', 'C1', 'A1'], loop: 1, S: { A: 'Em F/E Em Dm Em F G F', B: 'E F/E E Dm F G E E', C: 'Em F/E Em F/E' }, T: [
    { v: 'low', h: 1, c: 48, g: 0.34, rel: 1 }, { v: 'cello', p: '0 - - - 0 - 0 -', u: .5, lo: 45, len: 1.7, g: .42 }, { v: 'horn', n: { A: 'E4,2 F4,1 E4 | C4,3 A3,1 | B3,1 E4 G4,1.5 F4,.5 | D4,3 -,1 | E4,1 G4 B4,1.5 A4,.5 | A4,1.5 G4,.5 F4,2 | G4,1 A4 B4 D5 | C5,2 A4,1 F4' }, g: 0.85, e: .25, pan: .1 },
    { v: 'flute', n: { B: 'B4,1.5 C5,.5 B4,1 G#4 | A4,2 C5,1 A4 | B4,1 G#4 E4,2 | F4,1 A4 D5,2 | C5,1.5 A4,.5 F4,1 A4 | B4,1.5 A4,.5 G4,1 D5 | B4,1 C5,.5 B4 G#4,1 F4 | E4,3 -,1' }, g: 0.55, e: .45, pan: -.1 }, { v: 'stab', p: '0 - 0 0 - 0 - 0', u: .5, lo: 50, g: .28, on: /A1|B|C1/ },
    { v: 'lute', p: '1 2 3 2 4 3 2 3', u: .5, lo: 52, g: 0.45, e: .25, pan: .3, on: /B/ }, { d: { boom: 'X.......x.......', taiko: 'x..x..x...x.x...|x..x..x...x.x.xx', shaker: 'x.xxx.xxx.xxx.xx' }, u: .25, g: .5, on: /A|B|C1/ }, { d: { anvil: '............x...|................' }, u: .25, g: 0.8, on: /A/ }, { d: { gong: 'x' }, once: 1, g: .4, on: /C/ }, ...FIGHT] },
  cave: { bpm: 88, m: 3, form: ['C0', 'A0', 'B1', 'A1', 'C1'], loop: 0, S: { A: 'Cmaj7 D/C Bm7 Em7 Cmaj7 D Gmaj7 Gmaj7', B: 'Am7 Bm7 Cmaj7 D Em7 Bm7 Cmaj7 D', C: 'Cmaj7 D/C Cmaj7 D/C' }, T: [
    { v: 'kalimba', p: '0 3 5 6 5 3', u: .5, lo: 55, g: 0.55, e: .45, pan: -.2 }, { v: 'glass', h: 1, c: 76, g: 0.27, rel: 1.2, on: /A|C/ }, { v: 'choir', h: 1, c: 64, g: .24, rel: 1.4, on: /B|A1|C1/ }, { v: 'strings', h: 1, c: 59, g: .22, rel: 1.4 },
    { v: 'bell', n: { A: 'G5,2 B5,1 | A5,3 | F#5,2 A5,1 | G5,3 | E5,1 G5 B5 | A5,2 F#5,1 | D5,3 | -', B: 'E5,2 G5,1 | F#5,2 D5,1 | G5,2 B5,1 | D6,3 | B5,2 G5,1 | A5,1 F#5 D5 | E5,3 | -' }, g: 1.1, e: .5, pan: .15 }, { v: 'glass', p: '- - - - 8 - - - - - 9 - - 7 - - - -', u: .5, lo: 72, g: 0.42, e: .6, pan: .4 }, { v: 'bass', p: '0 - -', u: 1, lo: 48, len: 2.7, g: .3 }, ...FIGHT3] },
  // Страж: каменная поступь, медь и мужской хор
  guardian: { bpm: 94, m: 4, boss: 1, form: ['I0', 'A0', 'A1', 'B1', 'A2', 'B2'], loop: 1, S: { I: 'Dm Dm', A: 'Dm Dm Bb C Dm Dm/F Gm A', B: 'Bb C Dm Dm Gm Bb C#dim A' }, T: [
    { v: 'tuba', p: '0! 0 - 0 2 - 1 0', u: .5, lo: 50, g: 0.7, pan: -.08 }, { v: 'stab', p: '0! 0 0 - 0 0 3 0 0! 0 0 - 3 - 2 0', u: .25, lo: 50, g: .5, pan: .12, on: /A[12]|B/ }, { v: 'low', h: 1, c: 53, g: .5, rel: .6, on: /[AB]/ },
    { v: 'horn', n: { A: 'D4,1.5 A4,.5 A4,2 | G4,1 F4,.5 E4 F4,2 | D4,1.5 Bb4,.5 Bb4,2 | A4,1 G4 E4,2 | D4,1 F4 A4 D5 | C5,1.5 Bb4,.5 A4,2 | Bb4,1 A4 G4 F4 | E4,2 C#4', B: 'D4,2 F4 | E4 G4 | F4 A4 | A4,3 -,1 | G4,2 Bb4 | F4 D5 | E4 G4 | C#4 E4' }, g: 0.95, e: .15, pan: .08 },
    { v: 'chant', n: { B: 'F5,2 D5 | E5,3 C5,1 | D5,4 | A4,2 D5 | Bb4 G4 | D5 Bb4 | G4 E4 | A4,4' }, g: 0.6, rel: .7, e: .2 }, { v: 'violin', n: { A: 'D4,1.5 A4,.5 A4,2 | G4,1 F4,.5 E4 F4,2 | D4,1.5 Bb4,.5 Bb4,2 | A4,1 G4 E4,2 | D4,1 F4 A4 D5 | C5,1.5 Bb4,.5 A4,2 | Bb4,1 A4 G4 F4 | E4,2 C#4' }, tr: 12, g: 0.62, rel: .25, on: /A2/ },
    { d: { boom: 'X.......X.......', taiko: 'X..x..x.X..x.xxx|X..x..x.X.x.x.xx', anvil: '....x.......x...' }, u: .25, g: 0.62 }, { d: { crash: 'x', gong: 'x' }, once: 1, g: .5 }] },
  // Некромант: костяной вальс с органом
  necro: { bpm: 152, m: 3, boss: 1, form: ['I0', 'A0', 'A1', 'B1', 'A2', 'B2'], loop: 1, S: { I: 'Dm Dm A7 A7', A: 'Dm Dm A7/C# A7/C# A7/E A7 Dm/F Dm Gm Gm/Bb Dm/A Dm Edim A7 Dm A7', B: 'Gm Gm Dm Dm A7 A7 Dm D7 Gm Gm Dm Dm Bb Edim A7 A7' }, T: [
    { v: 'tuba', p: '0! - - 3 - -', u: 1, lo: 45, g: .6 }, { v: 'lute', p: '- 2 3 - 2 4', u: 1, lo: 57, g: 0.78, pan: -.25 }, { v: 'lute', p: '- 4 5 - 4 3', u: 1, lo: 57, g: 0.72, pan: .25 }, { v: 'organ', h: 1, c: 60, g: .26, rel: .2, on: /A[12]|B/ }, { v: 'low', h: 1, c: 53, g: .34, rel: .5, on: /B|A2/ },
    { v: 'flute', n: { A: 'A5,1 G#5,.5 A5 F5,1 | D5 E5 F5 | G5 F5,.5 G5 E5,1 | C#5 E5 G5 | Bb5 A5,.5 Bb5 G5,1 | E5 C#5 A4 | F5 E5,.5 F5 D5,1 | A5,3 | D6,1 C#6,.5 D6 Bb5,1 | G5 Bb5 D6 | C6 A5 F5 | D5 F5 A5 | G5 E5 Bb4 | C#5 E5 G5 | F5 D5 A4 | C#5 E5 A5' }, g: .62, e: .2, pan: .1 },
    { v: 'bell', n: { A: 'A5,3 | D5 | E5 | G5 | G5 | E5 | F5 | A5 | D6 | Bb5 | A5 | F5 | E5 | C#5 | D5 | A5' }, tr: 12, g: 0.36, e: .3, pan: .35, on: /A[12]/ }, { v: 'violin', n: { B: 'Bb5,3 | D5 | A5 | F5 | G5 | E5 | F5,2 E5,1 | F#5,3 | G5,2 A5,1 | Bb5,3 | A5,2 G5,1 | F5,3 | D5 | Bb4 | C#5 | E5' }, g: 0.76, rel: .4, e: .2, pan: -.1 }, { v: 'chant', n: { B: 'Bb4,3 | G4 | F4 | D5 | C#5 | A4 | A4 | C5 | Bb4 | D5 | D5 | A4 | F4 | G4 | A4 | C#5' }, g: 0.42, rel: .5, on: /B2/ },
    { d: { boom: 'X.....|......', bone: '..x.x.|..x.xx', rim: '..x.x.' }, u: .5, g: 0.7 }, { d: { taiko: 'X...x.|x.x.x.', shaker: 'x.xxx.' }, u: .5, g: 0.45, on: /A2|B/ }, { d: { gong: 'x' }, once: 1, g: .5 }] },
  // Виверна: скачка, погоня, широкая мелодия меди
  wyvern: { bpm: 152, m: 4, boss: 1, form: ['I0', 'A0', 'A1', 'B1', 'A2', 'C1', 'B2'], loop: 1, S: { I: 'Em Em Em Em', A: 'Em Em C D Em G C B7', B: 'Am Em F B7 Am Em F#dim B7', C: 'C D Em Em C D B7sus4 B7' }, T: [
    { v: 'stab', p: '0! - 0 0 0! - 0 0 0! - 0 0 3 - 2 0', u: .25, lo: 52, g: 0.52, pan: -.12 }, { v: 'bass', p: '0! 0 0 0 0 0 3 0', u: .5, lo: 45, len: .45, g: .6 }, { v: 'strings', h: 1, c: 64, g: .32, rel: .4, on: /[ABC]/ },
    { v: 'horn', n: { A: 'E4,3 B3,1 | D4,2 C4,1 B3 | C4,3 G4,1 | F#4,2 E4,1 D4 | E4,2 B4 | D5,2 B4,1 G4 | C5,2 B4,1 A4 | B4,3 -,1', B: 'A4,2 C5 | B4,3 G4,1 | A4,2 F4 | F#4 B4 | C5 E5 | B4 G4 | A4,1 G4 F#4 E4 | D#4,2 F#4' }, g: 1, e: .15, pan: .08 }, { v: 'violin', n: { A: 'E5,3 B4,1 | D5,2 C5,1 B4 | C5,3 G5,1 | F#5,2 E5,1 D5 | E5,2 B5 | D6,2 B5,1 G5 | C6,2 B5,1 A5 | B5,3 -,1' }, g: 0.68, rel: .25, pan: -.15, on: /A[12]/ },
    { v: 'chant', n: { C: 'E5,4 | F#5 | G5 | B5,2 G5 | E5,4 | D5 | E5 | D#5', B: 'E5,4 | G5 | F5 | D#5 | E5 | G5 | C5 | B4' }, g: 0.6, rel: .5, e: .2 }, { v: 'flute', p: '3 4 5 6 5 4 3 4', u: .25, lo: 64, len: .24, g: 0.34, pan: .3, on: /C|B2/ },
    { d: { taiko: 'X.xxX.xxX.xxX.xx|X.xxX.xxX.xxXxxx', snare: '....X.......X...|....X.......X.x.', boom: 'X.......X.......' }, u: .25, g: 0.5 }, { d: { shaker: 'x.x.x.x.' }, u: .5, g: 0.8, on: /A2|B|C/ }, { d: { crash: 'x' }, once: 1, g: .6 }] },
  // Матка жиж: тяжёлый прыгучий шаг, туба и хлюпанье
  queen: { bpm: 104, m: 4, sw: .64, boss: 1, form: ['I0', 'A0', 'A1', 'B1', 'A2', 'B2'], loop: 1, S: { I: 'Cm Cm', A: 'Cm Cm Ab7 G7 Cm Fm Ab G7', B: 'Fm Cm Fm Cm Ab Eb D7 G7' }, T: [
    { v: 'tuba', p: '0! - - 0 3! - 0 -', u: .5, lo: 48, g: 0.8 }, { v: 'bass', p: '0! - - 0 3 - 0 -', u: .5, lo: 48, len: .5, g: .5 }, { v: 'lute', p: '- 2 - 3 - 2 - 4', u: .5, lo: 55, g: 0.75, pan: -.25 }, { v: 'stab', p: '- - 2 - - - 3 2', u: .5, lo: 55, g: .42, pan: .2, on: /A[12]|B/ },
    { v: 'horn', n: { A: 'C4,1 Eb4,.5 F#4 G4,1 F#4,.5 F4 | Eb4,1 C4,.5 Eb4 C4,2 | C4,1 Eb4,.5 Ab4 G4,1 F#4,.5 F4 | D4 F4 B3,1 G3,2 | C4,1 Eb4,.5 G4 C5,1 Bb4,.5 G4 | Ab4,1 F4,.5 Ab4 F4,2 | Ab4,.5 G4 F#4 F4 Eb4,1 C4 | D4 B3 G3 -' }, g: 0.86, pan: .05 }, { v: 'flute', n: { A: 'C5,1 Eb5,.5 F#5 G5,1 F#5,.5 F5 | Eb5,1 C5,.5 Eb5 C5,2 | C5,1 Eb5,.5 Ab5 G5,1 F#5,.5 F5 | D5 F5 B4,1 G4,2 | C5,1 Eb5,.5 G5 C6,1 Bb5,.5 G5 | Ab5,1 F5,.5 Ab5 F5,2 | Ab5,.5 G5 F#5 F5 Eb5,1 C5 | D5 B4 G4 -' }, tr: 12, g: .34, pan: .25, on: /A[12]/ },
    { v: 'low', h: 1, c: 51, g: .42, rel: .5, on: /B|A2/ }, { v: 'chant', n: { B: 'Ab4,2 C5 | G4 Eb4 | F4 Ab4 | G4,3 -,1 | C5,2 Eb5 | Bb4 G4 | F#4 A4 | B4 D5' }, g: 0.6, rel: .4, e: .2 }, { v: 'organ', p: '- - 3 - - - 4 -', u: .5, lo: 60, len: .3, g: .3, on: /B/ },
    { d: { boom: 'X.......X..X....', tom: '...x..x....x..xx|...x..x...xx.xxx', squish: '....X.......X...|....X.......X..x' }, u: .25, g: 0.62 }, { d: { tek: 'x.xxx.xx' }, u: .5, g: .45, on: /[AB]/ }, { d: { gong: 'x' }, once: 1, g: .4 }] },
  // Белый вожак: ночная охота
  alpha: { bpm: 134, m: 4, boss: 1, form: ['I0', 'A0', 'A1', 'B1', 'A2', 'B2'], loop: 1, S: { I: 'Am Am', A: 'Am Am F G Am C Dm E7', B: 'F G Am Am F G E7sus4 E7' }, T: [
    { v: 'stab', p: '0! - 0 - 0 0 - 0 0! - 0 - 3 - 2 -', u: .25, lo: 50, g: .6, pan: -.1 }, { v: 'lute', p: '1 3 2 3 4 3 2 3', u: .5, lo: 57, g: .45, pan: .25 }, { v: 'bass', p: '0! - 0 0 - 0 0 -', u: .5, lo: 45, len: .6, g: .55 }, { v: 'low', h: 1, c: 53, g: .36, rel: .5, on: /B|A[12]/ },
    { v: 'flute', n: { A: 'A5,3 G5,1 | E5,3 -,1 | F5,1 A5 C6,1.5 B5,.5 | B5,2 G5 | A5,1 E5 C5 E5 | G5,2 E5 | F5,1 E5 D5 F5 | E5,2 G#5' }, g: 0.7, e: .35, pan: .1 }, { v: 'horn', n: { B: 'A4,2 C5 | B4 D5 | E5,3 C5,1 | A4,4 | A4,2 C5 | D5 B4 | A4 B4 | G#4 E4' }, g: 0.9, e: .15 }, { v: 'violin', n: { B: 'A5,2 C6 | B5 D6 | E6,3 C6,1 | A5,4 | A5,2 C6 | D6 B5 | A5 B5 | G#5 E5' }, g: 0.6, rel: .3, on: /B2/ },
    { d: { taiko: 'X..x..x.X.x...x.|X..x..x.X.x.x.xx', frame: '..x..x.x..x..x.x', boom: 'X...............' }, u: .25, g: 0.6 }, { d: { shaker: 'x.xxx.xx' }, u: .5, g: 0.8, on: /A[12]|B/ }, { d: { crash: 'x' }, once: 1, g: .4 }] },
  victory: { bpm: 100, m: 4, one: 1, form: ['A0'], S: { A: 'D G Em7.A7 Bb.C D D' }, T: [
    { v: 'horn', n: { A: 'A4,.33 A4 A4,.34 D5,1 F#5 A5 | B5,1.5 A5,.5 F#5,1 D5 | G5 F#5 E5 C#5 | D5,2 E5 | F#5,5 -,3' }, g: 1, e: .15, pan: -.05 }, { v: 'horn', n: { A: 'A4,.33 A4 A4,.34 D4,1 D4 F#4 | G4,1.5 F#4,.5 D4,1 B3 | B3 A3 A3 G3 | F4,2 G4 | A4,5 -,3' }, g: .7, pan: .15 },
    { v: 'strings', h: 1, c: 69, g: .5, rel: 1 }, { v: 'choir', h: 1, c: 66, g: .5, rel: 1.4 }, { v: 'tuba', p: '0! - 0 -', u: 1, lo: 45, g: .7 }, { v: 'bass', p: '0 - - -', u: 1, lo: 45, len: 3.5, g: .5 }, { v: 'harp', p: '1 2 3 4 5 6 7 8', u: .25, lo: 50, g: .4, pan: -.3, e: .3 }, { v: 'bell', n: { A: '-,1 D6 F#6 A6 | B6,1.5 A6,.5 F#6,1 D6 | G6 F#6 E6 C#6 | D6,2 E6 | F#6,1 D6 A5 F#5 | D6,4' }, g: .35, e: .3, pan: .3 },
    { d: { taiko: 'X...X...X..x..xx|X.......X...x.x.|X.......X...X...|X.x.x.xxX.x.xxxx|X...............|................', boom: 'X...............|................|................|........X.......|X...............|................', snare: 'xxx.X...X...X.xx|X...x...X...x.xx|X...x...X...x.xx|x.xxx.xxx.xxxxxx|X...............|................', crash: 'x...............|................|................|................|X...............|................' }, u: .25, g: .7 }] },
};

// ---------- часть темы → список нот [доля, дорожка, нота, длина в долях или 0, сила]
const memo = {};
export function expand(name, tok) {
  const key = name + tok; if (memo[key]) return memo[key]; const T = THEMES[name], L = tok[0], bars = words(T.S[L]), M = T.m, ch = []; bars.forEach((b, i) => { const q = b.split('.'); q.forEach((s, k) => ch.push({ t: (i + k / q.length) * M, d: M / q.length, ...chord(s) })); });
  const at = t => { let i = ch.length - 1; while (i && ch[i].t > t + 1e-6) i--; return ch[i]; }, out = [], total = bars.length * M, sw = T.sw || .5, S = t => { const b = Math.floor(t + 1e-6), f = t - b; return b + (f < .5 ? f * 2 * sw : sw + (f - .5) * 2 * (1 - sw)); }, acc = t => Math.abs(t % M) < .01 ? 1 : Math.abs(t % 1) < .01 ? .88 : .76;
  T.T.forEach((r, k) => {
    if (r.on && !r.on.test(tok)) return; const add = (t, n, d, v) => out.push([S(t), k, typeof n === 'number' ? n + (r.tr || 0) : n, d ? S(t + d) - S(t) : 0, v]);
    if (r.p) { const P = r.P ||= words(r.p); for (let i = 0; i * r.u < total - 1e-6; i++) { const w = P[i % P.length]; if (w === '-') continue; const t = i * r.u, c = at(t), n = parseInt(w); let m; if (!n) { m = r.lo - 12; while (m % 12 !== c.b) m++; } else { let q = 0; m = r.lo - 1; while (q < n) { m++; if (c.n.includes(m % 12)) q++; } } add(t, m, r.len || 0, w.endsWith('!') ? 1 : acc(t) * .86); } }
    else if (r.h) for (const c of ch) for (const p of c.n) { let m = r.c - 6; while (m % 12 !== p) m++; add(c.t, m, c.d, .9); }
    else if (r.n) { const s = r.n[L]; if (!s) return; let t = 0, d = 1; for (const w of words(s)) { const [n, l] = w.split(','); if (l) d = +l; if (n !== '-') { const m = midi(n); add(t, m, d, .8 + Math.min(.2, Math.max(0, (m - 60) * .006)) + (Math.abs(t % M) < .01 ? .06 : 0)); } t += d; } }
    else for (const q in r.d) { const s = r.d[q].replace(/\|/g, ''); if (r.once) { add(0, q, 0, 1); continue; } for (let i = 0; i * r.u < total - 1e-6; i++) { const w = s[i % s.length]; if (w !== '.') add(i * r.u, q, 0, w === 'X' ? 1 : .62); } }
  });
  return memo[key] = { ev: out.sort((a, b) => a[0] - b[0]), len: total };
}
// Какие ноты каких голосов нужны теме: ['harp:62', 'drum:taiko', ...], по ним заранее рисуются образцы. fight: нужны ли боевые дорожки
export const needs = (name, fight = true) => { const T = THEMES[name], q = new Set(); for (const tok of new Set(T.form)) for (const [, k, n] of expand(name, tok).ev) if (fight || !T.T[k].fight) q.add(T.T[k].d ? 'drum:' + n : T.T[k].v + ':' + n); return [...q]; };

// ---------- проигрыватель. get(голос, нота) → {b: AudioBuffer, r: скорость} или null, если образец ещё не готов
//   play(имя или null, плавность с), heat 0 или 1: бой поверх темы, tick() звать ~8 раз в секунду, cur: что играет, one: доигрывает ли разовая тема
const LOOK = 1.9, NEAR = .45, REST = 16; // на сколько секунд вперёд ставим ноты; боевые дорожки ближе, чтобы быстро включались; REST: тишина между кругами спокойных тем
export class Player {
  constructor(c, out, get) { Object.assign(this, { c, out, get, L: [], cur: null, heat: 0, hot: 0, pos: {} }); }
  play(name, fade = 2.4) {
    const c = this.c, now = c.currentTime, old = this.cur; if (old?.name === name && name) return; this.cur = null;
    if (old) { old.g.gain.cancelScheduledValues(now); old.g.gain.setTargetAtTime(0, now, Math.max(.05, fade / 4)); old.off = now + fade * 1.4 + .1; this.pos[old.name] = old.i; }
    if (!name) return; const T = THEMES[name], g = c.createGain(), lo = c.createGain(), fi = c.createGain(), q = this.cur = { name, T, g, lo, fi, ev: [], p: 0, len: 0, fq: [], nodes: [g, lo, fi], i: -1, t0: now + (T.boss || T.one ? .06 : .35) };
    lo.connect(g); fi.connect(g); g.connect(this.out); fi.gain.value = 0; this.hot = 0; g.gain.value = 0; g.gain.setTargetAtTime(1, now, T.boss || T.one ? .02 : fade / 4);
    // эхо в такт: влево, вправо, каждый раз тише и глуше
    let echo; if (T.T.some(r => r.e)) { const d = Math.min(1, 45 / T.bpm); echo = c.createBiquadFilter(); echo.type = 'lowpass'; echo.frequency.value = 2600; const a = c.createDelay(1.1), b = c.createDelay(1.1), f = c.createGain(); a.delayTime.value = b.delayTime.value = d; f.gain.value = .34; echo.connect(a); a.connect(b); b.connect(f); f.connect(a); this.pan(a, -.6, lo, q); this.pan(b, .6, lo, q); q.nodes.push(echo, a, b, f); }
    q.tr = T.T.map(r => { const n = c.createGain(); q.nodes.push(n); this.pan(n, r.pan || 0, r.fight ? fi : lo, q); if (r.e && echo) { const e = c.createGain(); e.gain.value = r.e; n.connect(e); e.connect(echo); q.nodes.push(e); } return n; });
    if (!T.boss && !T.one && this.pos[name] !== undefined) q.i = this.pos[name]; this.next(q, q.t0); this.L.push(q);
  }
  pan(n, v, to, q) { if (v && this.c.createStereoPanner) { const p = this.c.createStereoPanner(); p.pan.value = v; n.connect(p); p.connect(to); q.nodes.push(p); } else n.connect(to); }
  next(q, t) { const T = q.T; if (++q.i >= T.form.length) { if (T.one) { q.end = t; return; } q.i = T.loop || 0; if (!T.boss && !T.go && !this.heat && q.ev.length) t += REST; } const x = expand(q.name, T.form[q.i]); q.ev = x.ev; q.len = x.len; q.p = 0; q.t0 = t; }
  tick() {
    const now = this.c.currentTime; for (let i = this.L.length - 1; i >= 0; i--) {
      const q = this.L[i], spb = 60 / q.T.bpm; if (q.off && now > q.off) { q.nodes.forEach(n => n.disconnect()); this.L.splice(i, 1); continue; } if (q.off) continue;
      if (q !== this.cur) continue; if (q.end !== undefined) { if (now > q.end) { this.cur = null; q.off = now + 2; } continue; }
      const k = this.heat && !q.T.boss ? 1 : 0; if (k !== this.hot) { this.hot = k; q.fi.gain.setTargetAtTime(k, now, k ? .12 : .9); q.lo.gain.setTargetAtTime(k ? .62 : 1, now, k ? .3 : 1.2); if (k && !q.p && q.t0 > now + .6) q.t0 = now + .1; }
      for (let n = 0; n < 4000; n++) { const e = q.ev[q.p]; if (!e) { const end = q.t0 + q.len * spb; if (end > now + LOOK) break; this.next(q, end); if (q.end !== undefined) break; continue; } const t = q.t0 + e[0] * spb; if (t > now + LOOK) break; q.p++; if (t < now - .03) continue; if (q.T.T[e[1]].fight) q.fq.push([t, e]); else this.fire(q, t, e); }
      while (q.fq.length && q.fq[0][0] < now + NEAR) { const [t, e] = q.fq.shift(); if (k && t > now - .03) this.fire(q, t, e); }
    }
  }
  fire(q, t, [, k, n, d, v]) {
    const r = q.T.T[k], s = this.get(r.d ? 'drum' : r.v, n); if (!s) return; const c = this.c, a = c.createBufferSource(), g = c.createGain(), vol = v * r.g * (.94 + Math.random() * .12); t = Math.max(c.currentTime, t + (Math.random() - .5) * (r.d ? .005 : .013));
    a.buffer = s.b; a.playbackRate.value = s.r; g.gain.value = vol; a.connect(g); g.connect(q.tr[k]); a.start(t); if (d) { const e = t + d * 60 / q.T.bpm * .97, l = r.rel ?? .2; g.gain.setValueAtTime(vol, e); g.gain.setTargetAtTime(0, e, l / 3.2); a.stop(e + l * 1.5); }
  }
}
