// 牌面笔画使用同一套 100 × 136 坐标。桌面、牌河和手牌共用，不依赖设备安装的字库。
const ink = '#292520', red = '#bb3221', jade = '#11664c', paper = '#fffbee'
const pine = '#154936', blue = '#204561', gold = '#d29943'
interface Layer { d: string; fill: string; stroke?: string; width?: number }
const solid = (d: string, fill = ink): Layer => ({ d, fill })
const line = (d: string, stroke: string, width: number): Layer => ({ d, stroke, width, fill: 'none' })
const painted = (d: string, fill: string, stroke: string, width: number): Layer => ({ d, fill, stroke, width })
const dot = (x: number, y: number, r: number) => `M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z`
const figures = [
  'M10 37C33 40 70 25 81 31Q92 36 90 43Q86 45 76 42Q58 38 25 46Q16 47 10 37',
  'M29 23Q39 25 58 17Q70 14 72 24Q69 27 43 31Q34 32 29 23M10 47Q21 50 67 41Q84 38 89 50Q88 55 77 52Q58 48 26 56Q16 57 10 47',
  'M26 17Q34 19 59 12Q71 10 73 19Q67 22 39 25Q30 26 26 17M32 32Q42 33 58 28Q69 26 69 35L42 40Q35 39 32 32M12 50Q28 51 69 44Q81 42 88 53Q88 57 76 55Q54 53 27 58Q17 59 12 50',
  'M11 24Q17 21 23 24L73 16Q84 15 90 25L78 51Q75 56 69 51L32 56Q25 62 22 54ZM25 31L31 48L69 43L76 24L61 26L60 35L69 38L64 42Q52 45 51 37L52 27L46 28Q46 44 32 46Q38 35 36 29Z',
  'M25 17L66 11Q80 11 76 19L53 22L49 30L66 27Q77 29 74 36L70 45Q86 42 90 54Q57 49 20 58Q14 58 10 49L31 48L36 38Q23 42 21 32L39 31L42 23Q29 28 25 17M46 37L42 47L59 45L62 35Z',
  'M40 10Q60 11 56 26Q45 30 40 10M13 29Q39 30 73 22Q84 22 88 32Q74 31 27 38Q18 39 13 29M36 36L46 43Q33 58 15 59Q28 50 36 36M57 36Q77 39 83 53Q81 62 72 57Z',
  'M31 12Q45 11 47 17L45 31L75 21Q87 21 88 31L44 40Q42 55 66 48L76 36Q78 46 83 52Q80 63 49 60Q32 59 33 43L20 48Q14 48 10 38L34 34Z',
  'M33 21Q43 20 46 29Q33 52 9 57Q27 39 33 21M53 16Q61 15 64 23Q73 39 94 47Q90 55 74 54Q68 55 53 16',
  'M34 10Q46 12 47 20L45 25L61 20Q72 20 73 29L65 45Q64 51 79 47L84 35L89 50Q92 59 67 59Q49 58 54 44L60 29L43 34Q38 55 12 61Q25 51 31 37Q19 42 15 31L34 28Z',
]
// 萬，草头、田和禺分笔，内框反向留白。
const wan = 'M20 71L33 70L31 62Q42 60 42 69L55 68L59 59Q69 59 66 67Q77 63 81 73L63 74L57 81L54 74L43 76L39 81L35 76Q22 80 20 71M25 83L65 78Q73 77 75 84L68 98L56 99L56 102L75 99Q85 100 85 107L80 123Q77 131 64 120L71 120L75 107L55 109L54 115L60 114L58 110Q70 112 68 121L63 119L40 124Q35 125 33 116L44 116L45 110L26 113L29 127Q21 131 18 117L12 107L45 103L45 100L31 102ZM36 87L37 96L61 93L63 84ZM44 84L54 83L53 97L45 98ZM35 90L65 87L64 91L35 94Z'

const honors = [
  'M15 34L45 29L43 13Q58 14 58 21L56 28L78 24Q85 24 88 34L56 37L56 45L73 41Q82 41 84 50L76 79L66 78L57 80Q71 95 96 100Q92 111 76 108L55 88L55 117Q50 131 43 118L45 92Q25 111 6 111L37 82L24 85L16 48L28 50L45 47L45 39Q20 46 15 34M29 58L32 75L66 70L70 51ZM45 53L55 50L55 78L45 80ZM29 62L70 57L68 64L29 69Z',
  'M19 34L45 30L43 13Q61 15 58 25L56 29L76 25Q85 26 87 35L54 39L53 50L78 46Q89 47 89 58L82 113Q78 132 59 112L70 112L76 56L26 62L30 112Q25 125 18 111L12 52L23 54L42 51L44 40Q23 45 19 34M30 64Q41 62 43 73L50 72L57 59L66 63L59 72L65 71L68 78L54 80L53 86L66 84L69 92L53 94L51 110L46 115L42 96L34 98L30 89L43 88L43 81L34 83L30 75L37 74Z',
  'M20 26Q36 28 67 19Q80 17 81 29L59 33L57 49L77 45Q88 45 91 57L80 107Q78 117 69 111L32 116Q25 123 20 111L9 52L21 54L36 52L36 36Q23 38 20 26M24 64L31 105L68 100L76 56L57 59L56 74L59 77L68 70L70 80Q62 92 49 84L48 60L44 61Q44 84 29 90Q35 77 35 62ZM45 35L45 51L49 50L50 34Z',
  'M28 22Q43 23 42 33L40 111Q32 128 28 107L30 91Q16 107 8 94L30 76L30 60Q13 70 10 53L30 49ZM51 21Q66 20 66 30L62 64Q73 53 78 42L88 53Q78 66 62 73L62 93Q62 103 80 97L86 78L92 100Q89 117 63 112Q49 109 50 93L54 34Z',
  'M43 11Q59 16 58 24L56 43L74 39Q85 37 92 49L79 81Q76 89 68 83L56 84L55 116Q53 127 48 127Q44 124 44 114L44 86L29 88Q23 96 18 83L9 46Q15 45 23 49L44 45L44 27L37 20ZM25 58L30 77L44 75L44 55ZM56 54L56 74L69 72L76 51Z',
  'M19 25L40 18L48 26L37 41L46 47L34 61Q23 77 5 79L25 55L13 47L19 41L29 47L35 30Q24 35 19 25M49 15L59 18L62 28L73 16L80 25L66 34L71 41L83 31L90 40L77 48L97 60Q85 67 74 60Q61 50 49 15M24 64L40 58L47 64L42 83L29 85L27 92L43 88L46 95L39 116Q34 129 19 114L30 115L34 99L22 102L16 97L22 78L34 76L36 69Q27 73 24 64M55 58L71 56L73 70L86 69Q86 80 66 79L64 65L60 67Q57 80 47 81ZM50 86L74 81L80 89L69 104L93 112Q86 123 73 118L62 110Q52 121 39 122L56 103L50 95L57 92L63 97L68 90Q56 96 50 86',
]

// 只在加载牌面时计算一次。把旋转后的坐标直接交给两端共用的 path，省去每张牌的嵌套变换。
function penAt(x: number, y: number, size: number, angle = 0) {
  const a = Math.cos(angle) * size, b = Math.sin(angle) * size
  const round = (value: number) => Math.round(value * 10) / 10
  return (u: number, v: number) => `${round(x + a*u - b*v)} ${round(y + b*u + a*v)}`
}

function lotus(): Layer[] {
  let light = '', dark = ''
  for (let i = 0; i < 12; i++) {
    const p = penAt(50, 68, 1, i * Math.PI / 6)
    const petal = `M${p(0,-17)}Q${p(-11,-26)} ${p(0,-30)}Q${p(11,-26)} ${p(0,-17)}Z`
    if (i % 2) light += petal
    else dark += petal
  }
  return [
    painted(dot(50,68,37.5), paper, jade, 5), solid(dot(50,68,32), pine),
    solid(light, paper), solid(dark, '#bfd49a'),
    painted(dot(50,68,16), red, paper, 3), painted(dot(50,68,8), gold, paper, 2.7),
    solid(dot(50,68,3.3), red),
  ]
}

function circles(rank: number): Layer[] {
  if (rank === 1) return lotus()
  // 内外圈用同一支笔，同色的筒合成一条路径。九筒只需三层。
  const rings = new Map<string, string>()
  const r = rank === 2 ? 21 : rank <= 5 ? 16.5 : rank === 6 ? 15 : 12.5
  function ring(x: number, y: number, color: string) {
    const outer = Math.round(r * 8.5) / 10, inner = Math.round(r * 3.2) / 10
    rings.set(color, (rings.get(color) ?? '') + dot(x,y,outer) + dot(x,y,inner))
  }
  if (rank === 2) [39,97].forEach(y => ring(50,y,jade))
  if (rank === 3) [jade,red,blue].forEach((color,i) => ring(28+i*22,29+i*39,color))
  if (rank === 4 || rank === 5) {
    for (const x of [28,72]) for (const y of [33,103]) ring(x,y,(x===28)===(y===33)?jade:blue)
    if (rank === 5) ring(50,68,red)
  }
  if (rank === 6 || rank === 7) {
    if (rank === 7) [0,1,2].forEach(i => ring(23+i*27,23+i*12,jade))
    for (const x of [31,69]) {
      if (rank === 6) ring(x,29,jade)
      for (const y of [73,108]) ring(x,y,red)
    }
  }
  if (rank === 8) for (const x of [33,67]) for (const y of [23,53,83,113]) ring(x,y,blue)
  if (rank === 9) for (const x of [22,50,78]) [blue,red,jade].forEach((color,i) => ring(x,30+i*38,color))
  return Array.from(rings, ([color,d]) => line(d, color, r * .3))
}

// 红缨幺鸡，白腹、青羽和双尾在小牌河里仍能辨认。
const bird: Layer[] = [
  line('M13 100Q44 92 84 95', pine, 5),
  solid('M69 94Q78 79 94 84Q83 97 69 94M30 98Q24 112 8 110Q12 98 30 98', jade),
  line('M41 81L39 94L32 97M54 83L52 94L47 98', ink, 4),
  painted('M57 77Q64 102 91 110Q80 115 73 111Q79 120 87 124Q59 123 42 80Z', jade, pine, 3.4),
  painted('M42 30Q31 14 43 11Q51 11 49 22Q58 7 65 14Q69 25 49 30', red, ink, 3),
  painted('M24 46L7 56L28 60', gold, ink, 3),
  painted('M20 50Q21 25 44 24Q64 24 67 45Q69 57 86 56Q84 72 65 82Q47 94 29 81Q16 71 20 50Z', '#2d8760', ink, 3.6),
  solid('M23 51Q28 29 46 35Q54 40 44 49Q32 60 57 80Q43 89 29 78Q19 70 23 51', paper),
  solid(dot(33,46,4.5)), solid(dot(34,44.5,1.4), paper),
  solid('M26 59Q27 54 37 54Q41 61 30 62Q26 62 26 59Z', red),
  painted('M49 56Q62 49 70 64Q69 72 57 75Q44 66 49 56Z', pine, ink, 2.4),
  line('M53 59Q54 65 59 67M60 58L65 63', '#bfce78', 3.4),
]

function bamboo(rank: number): Layer[] {
  if (rank === 1) return bird
  const stems = new Map<string, { body: string; light: string }>()
  const scale = rank === 8 ? .75 : rank >= 7 ? .68 : 1
  function stick(x: number, y: number, color = jade, angle = 0) {
    const p = penAt(x, y, scale, angle)
    const marks = stems.get(color) ?? { body: '', light: '' }
    // 竹节两端略宽，腰部内收。保留两段高光和叶鞘的横纹。
    marks.body += `M${p(-8,-17)}Q${p(-12,-26)} ${p(0,-24)}Q${p(12,-26)} ${p(8,-17)}`
      + `Q${p(5,-11)} ${p(7,-4)}Q${p(12,0)} ${p(7,4)}Q${p(5,11)} ${p(8,17)}`
      + `Q${p(12,25)} ${p(0,24)}Q${p(-12,25)} ${p(-8,17)}Q${p(-5,11)} ${p(-7,4)}`
      + `Q${p(-12,0)} ${p(-7,-4)}Q${p(-5,-11)} ${p(-8,-17)}Z`
    marks.light += `M${p(-2,-14)}L${p(-3,-6)}M${p(-3,5)}L${p(-2,14)}`
    for (const t of [-19,0,19]) marks.light += `M${p(-5,t)}Q${p(-2,t-2)} ${p(4,t-1)}`
    stems.set(color, marks)
  }
  if (rank === 2) [37,99].forEach(y => stick(50,y))
  if (rank === 3) { stick(50,37,red); for (const x of [24,76]) stick(x,99) }
  if (rank >= 4 && rank <= 6) {
    for (const x of rank===6?[22,50,78]:[23,77]) for (const y of [37,99]) stick(x,y)
    if (rank === 5) stick(50,68,red)
  }
  if (rank === 8) {
    for (const dx of [-1,1]) for (const dy of [-1,1]) {
      stick(50+dx*30,68+dy*30)
      stick(50+dx*15,68+dy*28,jade,dx*dy*.8)
    }
  }
  if (rank === 7 || rank === 9) {
    for (const x of [22,50,78]) for (const y of [28,68,108]) {
      if (rank===7 && x!==50 && y===28) continue
      stick(x,y,x===50 && (rank===9 || y===28)?red:jade)
    }
  }
  const layers: Layer[] = []
  for (const [color, marks] of stems) {
    layers.push(painted(marks.body, color, color === red ? '#8e2918' : pine, 2.4 * scale))
    layers.push(line(marks.light, color === red ? '#ff9968' : '#a8c986', 2.7 * scale))
  }
  return layers
}

export const faces: Layer[][] = [
  ...figures.map(d => [solid(d),solid(wan,red)]),
  ...Array.from({length:9},(_,i) => circles(i+1)),
  ...Array.from({length:9},(_,i) => bamboo(i+1)),
  ...honors.map((d,i) => [solid(d,i===4?red:i===5?jade:ink)]),
  [line('M20 20L80 19L80 116L20 117Z', blue, 6), line('M27 27L73 26L73 109L27 110Z', blue, 2.8),
    solid('M27 27L43 27L27 43ZM73 26L73 42L57 26ZM27 110L27 94L43 110ZM73 109L57 109L73 93Z', blue)],
]
