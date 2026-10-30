import { useMemo } from 'react'
import { cn } from './ui'

// A drawn cover for each cellar instead of a photo: fine lines in wine and cork
// tones. The cellar id picks the motif and its variation, so a cellar always
// keeps the same cover and no two look alike.

const MOTIFS = ['terraces', 'contours', 'rings', 'barrel', 'rows'] as const
type Motif = (typeof MOTIFS)[number]

const PAPER = '#f3ece3'
const COPPER = '#a4623e'
const WINE = '#6e2618'

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

// A small seeded random number generator (mulberry32).
function random(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n: number) => n.toFixed(1)

// A closed, gently wobbling ring around (cx, cy).
function ring(cx: number, cy: number, r: number, wobble: number[], phase: number[]): string {
  const pts: string[] = []
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2
    const k = 1 + wobble[0] * Math.sin(2 * a + phase[0]) + wobble[1] * Math.sin(3 * a + phase[1]) + wobble[2] * Math.sin(5 * a + phase[2])
    pts.push(`${f(cx + Math.cos(a) * r * k)},${f(cy + Math.sin(a) * r * k)}`)
  }
  return `M${pts.join('L')}Z`
}

type Line = { d: string; stroke: string; width: number; opacity?: number }
type Art = { bg: string; lines: Line[] }

function draw(motif: Motif, rnd: () => number): Art {
  const lines: Line[] = []
  switch (motif) {
    // Douro terraces: parallel lines following the hill.
    case 'terraces': {
      const p = [rnd() * 6, rnd() * 6, rnd() * 6]
      for (let i = -4; i < 30; i++) {
        const pts: string[] = []
        for (let x = -2; x <= 102; x += 3) {
          const y = i * 4 + 9 * Math.sin(x / 23 + p[0] + i * 0.05) + 5 * Math.sin(x / 11 + p[1] - i * 0.12) + 3 * Math.sin(x / 7 + p[2] + i * 0.2)
          pts.push(`${f(x)},${f(y)}`)
        }
        lines.push({ d: `M${pts.join('L')}`, stroke: i % 6 === 0 ? WINE : COPPER, width: i % 6 === 0 ? 0.55 : 0.35 })
      }
      return { bg: PAPER, lines }
    }
    // A terroir map: contour lines around two hills.
    case 'contours': {
      for (let h = 0; h < 2; h++) {
        const cx = 20 + rnd() * 60
        const cy = 20 + rnd() * 60
        const wobble = [0.12 + rnd() * 0.12, 0.08 + rnd() * 0.08, 0.04 + rnd() * 0.04]
        const phase = [rnd() * 6, rnd() * 6, rnd() * 6]
        for (let r = 3; r < 70; r += 3.4) {
          lines.push({ d: ring(cx, cy, r, wobble, phase.map((p) => p + r * 0.02)), stroke: COPPER, width: 0.35, opacity: h === 0 ? 1 : 0.7 })
        }
      }
      return { bg: PAPER, lines }
    }
    // The rings of a cork oak trunk, with the bark as a darker outer band.
    case 'rings': {
      const cx = 35 + rnd() * 30
      const cy = 35 + rnd() * 30
      const wobble = [0.03 + rnd() * 0.03, 0.02 + rnd() * 0.02, 0.01]
      const phase = [rnd() * 6, rnd() * 6, rnd() * 6]
      let r = 1.2
      while (r < 46) {
        lines.push({ d: ring(cx, cy, r, wobble, phase), stroke: r > 40 ? WINE : COPPER, width: r > 40 ? 0.7 : 0.3 })
        r += 0.9 + rnd() * 1.4
      }
      return { bg: PAPER, lines }
    }
    // A barrel seen from the side: staves bulging at the middle, with its hoops.
    case 'barrel': {
      const bulge = 9 + rnd() * 6
      const tilt = -3 + rnd() * 6
      for (let s = -14; s <= 14; s++) {
        const x = 50 + s * 3.4
        const pts: string[] = []
        for (let k = 0; k <= 24; k++) {
          const u = k / 24
          const y = -2 + u * 104
          pts.push(`${f(x + (s / 14) * bulge * Math.sin(u * Math.PI) + tilt * (u - 0.5))},${f(y)}`)
        }
        lines.push({ d: `M${pts.join('L')}`, stroke: s % 5 === 0 ? WINE : COPPER, width: s % 5 === 0 ? 0.5 : 0.32 })
      }
      for (const [y, w] of [
        [14 + rnd() * 6, 0.9],
        [30 + rnd() * 4, 0.5],
        [66 + rnd() * 4, 0.5],
        [80 + rnd() * 6, 0.9],
      ]) {
        const sag = (Math.sin(((y as number) / 100) * Math.PI) * bulge) / 3
        lines.push({ d: `M-2,${f(y as number)}Q50,${f((y as number) + (y < 50 ? -sag : sag))} 102,${f(y as number)}`, stroke: WINE, width: w as number })
      }
      return { bg: PAPER, lines }
    }
    // Vineyard rows running up a hill, wider apart near the eye.
    case 'rows': {
      const bend = 10 + rnd() * 14
      const lean = -8 + rnd() * 16
      const horizon = 8 + rnd() * 18
      for (let i = -6; i < 30; i++) {
        const xb = -60 + i * 7.5
        const xt = 22 + lean + i * 2.2
        const pts: string[] = []
        for (let k = 0; k <= 24; k++) {
          const u = k / 24
          const y = 102 - u * (102 - horizon)
          const x = xb + (xt - xb) * Math.pow(u, 0.7) + bend * Math.sin(u * Math.PI) * (1 - i / 40)
          pts.push(`${f(x)},${f(y)}`)
        }
        lines.push({ d: `M${pts.join('L')}`, stroke: i % 6 === 0 ? WINE : COPPER, width: i % 6 === 0 ? 0.55 : 0.35 })
      }
      // The ridge line along the top of the hill.
      lines.push({ d: `M-2,${f(horizon + 2)}Q50,${f(horizon - 6)} 102,${f(horizon + 4)}`, stroke: WINE, width: 0.5 })
      return { bg: PAPER, lines }
    }
  }
}

// index: the cellar's place in the list, so neighbours never share a motif.
export function CellarArt({ seed, index, className }: { seed: string; index?: number; className?: string }) {
  const art = useMemo(() => {
    const h = hash(seed)
    return draw(MOTIFS[(index ?? h) % MOTIFS.length], random(h))
  }, [seed, index])

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className={cn('block dark:brightness-[0.85]', className)} aria-hidden="true">
      <rect width="100" height="100" fill={art.bg} />
      {art.lines.map((l, i) => (
        <path key={i} d={l.d} fill="none" stroke={l.stroke} strokeWidth={l.width} strokeOpacity={l.opacity ?? 1} strokeLinecap="round" />
      ))}
    </svg>
  )
}
