// What the time of day does to the lake: which of its four parts a day is in, how much there is of the light of each, and where
// the sun and the moon stand.

/** The parts of a day, and the hour at which each of them begins. */
const PARTS = [['morning', 5], ['afternoon', 12], ['evening', 17], ['night', 20]]

// The hours in which the light of one part goes over into that of the next, in the same order
const CHANGES = [[4.5, 6.25], [9.5, 12], [15.75, 17.25], [18.4, 20]]

// Where the sun and the moon stand at which hour: across the screen from -1 (left) to 1 (right), and up from 0 (its lower edge) to
// 1. A wide screen shows them best between the cards and beside the headline, an upright one only beside the headline, where its
// lines leave some room at the right.
const SUN = {
  wide: [[5.5, -0.32, 0.18], [6.5, -0.27, 0.37], [8.5, -0.12, 0.6], [10, 0.14, 0.72], [11.25, 0.36, 0.83], [13, 0.48, 0.885],
    [15, 0.54, 0.86], [16.5, 0.545, 0.7], [17.5, 0.55, 0.54], [18.2, 0.55, 0.4], [19, 0.55, 0.16]],
  upright: [[5.5, 0.85, 0.18], [6.4, 0.86, 0.5], [7.3, 0.85, 0.625], [8.5, 0.8, 0.685], [10.5, 0.74, 0.705], [13, 0.73, 0.725],
    [15.5, 0.77, 0.7], [17, 0.84, 0.655], [18.2, 0.86, 0.56], [19, 0.85, 0.16]],
}
const MOON = { // the hours after midnight go on after 24
  wide: [[17.5, 0.06, 0.2], [18.75, 0.22, 0.62], [20, 0.4, 0.84], [22, 0.54, 0.885], [25, 0.66, 0.885], [27.5, 0.78, 0.74],
    [29, 0.86, 0.5], [30.25, 0.92, 0.2]],
  upright: [[17.5, 0.85, 0.2], [18.75, 0.86, 0.58], [20, 0.81, 0.665], [22, 0.75, 0.7], [25.5, 0.75, 0.71], [28, 0.82, 0.66],
    [29.25, 0.86, 0.5], [30.25, 0.85, 0.2]],
}
const HORIZON = 0.33

const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14)
const MOON_MONTH = 29.530588853 * 86_400_000

const clamp = (value) => Math.min(1, Math.max(0, value))
const mix = (from, to, part) => from + (to - from) * part
/** From 0 to 1 between two values, slowly at both ends. */
const ease = (from, to, value) => {
  const part = clamp((value - from) / (to - from))
  return part * part * (3 - 2 * part)
}

/** The hour of the day, with its minutes behind the point: 20.5 is half past eight in the evening. */
export const hourOf = (date) => date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600 + date.getMilliseconds() / 3_600_000

/** 'morning', 'afternoon', 'evening' or 'night' */
export const partAt = (hour) => PARTS.findLast(([, begin]) => hour >= begin)?.[0] ?? 'night'
export const partNow = () => partAt(hourOf(new Date()))

/** How much there is of the light of each part. Together they are 1. */
export function lightAt(hour) {
  const [morning, afternoon, evening, night] = CHANGES.map(([from, to]) => ease(from, to, hour))
  return { night: 1 - morning + night, morning: morning - afternoon, afternoon: afternoon - evening, evening: evening - night }
}

/** The part whose light there is the most of. */
export const strongestAt = (hour) => Object.entries(lightAt(hour)).reduce((most, one) => (one[1] > most[1] ? one : most))[0]

/** A value for each part of the day, such as a colour, mixed like the light is at that hour. */
export const mixed = (light, values) => Object.entries(light).reduce((sum, [part, share]) => sum + share * values[part], 0)

/** How far the moon is on its way from new (0) over full (0.5) to new again (1), really. */
export const moonAge = (date) => ((((date - NEW_MOON) / MOON_MONTH) % 1) + 1) % 1

/** Where the sun or the moon stands, and how much of it is above the mountains. An upright screen is 1, a wide one 0. */
const standing = ({ wide, upright }, hour, shape, climb = 1) => {
  const high = HORIZON + (along(wide, 2, hour) - HORIZON) * climb
  const [x, y] = [mix(along(wide, 1, hour), along(upright, 1, hour), shape), mix(high, along(upright, 2, hour), shape)]
  return { x, y, up: ease(HORIZON - 0.12, HORIZON + 0.06, y) }
}
export const sunAt = (hour, shape, climb) => standing(SUN, hour, shape, climb)
export const moonAt = (hour, shape, climb) => standing(MOON, hour < 12 ? hour + 24 : hour, shape, climb)

/** A smooth curve through the points of a path. It stays at both ends for the hours outside. */
function along(path, at, hour) {
  const next = path.findIndex(([time]) => time > hour)
  if (next < 1) return path.at(next)[at]
  const [before, from, to, after] = [next - 2, next - 1, next, next + 1].map((index) => path[index] ?? null)
  const long = to[0] - from[0]
  const slope = (a, b) => ((b[at] - a[at]) / (b[0] - a[0])) * long
  const [leaving, arriving] = [slope(before ?? from, to), slope(from, after ?? to)]
  const part = (hour - from[0]) / long
  const back = 1 - part
  return back * back * (1 + 2 * part) * from[at] + back * back * part * leaving
    + part * part * (3 - 2 * part) * to[at] - part * part * back * arriving
}
