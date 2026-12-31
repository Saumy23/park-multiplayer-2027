// World coordinates. The entrance faces the park, toward negative Z.
export const house = { x: -10, z: 25, half: 5.5, door: 2.05, sofa: 23.85 }
export const inside = (p) =>
  !!p &&
  Math.abs(p.x - house.x) < house.half &&
  Math.abs(p.z - house.z) < house.half
export const atSofa = (p) =>
  inside(p) && Math.hypot(p.x - house.x, p.z - house.sofa) < 2.95
export const closeHouse = (p) => !!p && Math.abs(p.x - house.x) < 10 && p.z > 13
const walls = [
  [-5.5, -5.5, -5.5, 5.5],
  [5.5, -5.5, 5.5, 5.5],
  [-5.5, 5.5, 5.5, 5.5],
  [-5.5, -5.5, -2.05, -5.5],
  [2.05, -5.5, 5.5, -5.5],
]
function valid(x, z) {
  if (x < -18 || x > 18 || z < -18 || z > 33) return false
  x -= house.x
  z -= house.z
  return !walls.some(
    ([a, b, c, d]) =>
      x > a - 0.46 && x < c + 0.46 && z > b - 0.46 && z < d + 0.46,
  )
}
// Axis-separated, small steps also sweep the partner's arc when turning.
export function slide(p, x, z) {
  const n = Math.max(1, Math.ceil(Math.hypot(x - p.x, z - p.z) / 0.22))
  const dx = (x - p.x) / n,
    dz = (z - p.z) / n
  for (let i = 0; i < n; i++) {
    if (valid(p.x + dx, p.z)) p.x += dx
    if (valid(p.x, p.z + dz)) p.z += dz
  }
}
export function frameTime(g, t) {
  return g.step + (g.paused ? 0 : Math.max(0, t - g.anchor) / g.interval)
}
export function updateShow(g, action, t) {
  const step = frameTime(g, t)
  if (action === 'wish') {
    if (t - g.wish >= 10000) g.wish = t
    return
  }
  if (action === 'next' || action === 'prev')
    g.step = (g.paused ? step : Math.floor(step)) + (action === 'next' ? 1 : -1)
  else if (action === 'speed') {
    g.step = step
    g.interval = g.interval === 1000 ? 1500 : g.interval === 1500 ? 3000 : 1000
  } else if (action === 'pause' || action === 'play') {
    g.step = step
    g.paused = action === 'pause'
  } else return
  g.anchor = t
}
