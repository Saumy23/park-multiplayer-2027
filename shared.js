export const rides = [
  [-10, -6],
  [10, -6],
  [9, 9],
]
export const styles = ['Slow Romantic', 'Cute Bounce', 'Twirl']
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const floor = (p) => Math.hypot(p.x, p.z) <= 4
export const near = (p, i) =>
  rides[i] && Math.hypot(p.x - rides[i][0], p.z - rides[i][1]) < 5.6
export const actions = [
  'Send Heart',
  'Hug',
  'Blow Kiss',
  'Wave',
  'Jump Together',
  'Fireworks',
  'Call Partner',
  'Countdown',
  'Chat',
  'Shower',
]
export const preset = [
  'Happy New Year jaan ❤️',
  'Tumhare saath har saal special hai',
  'Dance karein?',
]
