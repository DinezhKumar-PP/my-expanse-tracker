import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hourOf, lightAt, mixed, moonAge, moonAt, partAt, strongestAt, sunAt } from './day.js'

const EVERY_MINUTE = Array.from({ length: 24 * 60 }, (_, minute) => minute / 60)
const WIDE = 0
const PHONE = 1

test('a day has a morning, an afternoon, an evening and a night', () => {
  const parts = { 0: 'night', 4.99: 'night', 5: 'morning', 11.99: 'morning', 12: 'afternoon', 16.99: 'afternoon', 17: 'evening', 19.99: 'evening', 20: 'night', 23.99: 'night' }
  for (const [hour, part] of Object.entries(parts)) assert.equal(partAt(Number(hour)), part, `at ${hour}`)
  assert.equal(hourOf(new Date(2026, 11, 28, 20, 30)), 20.5)
})

test('each part has its own light, and one goes over into the next', () => {
  assert.deepEqual([1, 8, 14, 18, 22].map(lightAt), [
    { night: 1, morning: 0, afternoon: 0, evening: 0 },
    { night: 0, morning: 1, afternoon: 0, evening: 0 },
    { night: 0, morning: 0, afternoon: 1, evening: 0 },
    { night: 0, morning: 0, afternoon: 0, evening: 1 },
    { night: 1, morning: 0, afternoon: 0, evening: 0 },
  ])
  let before = lightAt(23.99)
  for (const hour of EVERY_MINUTE) {
    const light = lightAt(hour)
    const shares = Object.values(light)
    assert.ok(Math.abs(shares.reduce((sum, share) => sum + share) - 1) < 1e-9 && shares.every((share) => share >= 0), `at ${hour}`)
    assert.ok(shares.filter((share) => share > 0).length <= 2, `at ${hour}`)
    for (const part of Object.keys(light)) assert.ok(Math.abs(light[part] - before[part]) < 0.03, `${part} at ${hour}`)
    before = light
  }
  assert.deepEqual([4, 5, 8, 11.5, 14, 16.8, 18, 19.5].map(strongestAt), ['night', 'night', 'morning', 'afternoon', 'afternoon', 'evening', 'evening', 'night'])
  assert.equal(mixed(lightAt(14), { night: 7, morning: 5, afternoon: 4, evening: 6 }), 4)
})

test('the sun stands highest around noon, and is gone at night', () => {
  for (const shape of [WIDE, PHONE]) {
    const [early, noon, late] = [7, 13, 17.5].map((hour) => sunAt(hour, shape))
    assert.ok(noon.y > early.y && noon.y > late.y)
    assert.deepEqual([3, 13, 17, 19.5, 23].map((hour) => sunAt(hour, shape).up), [0, 1, 1, 0, 0])
  }
})

test('on a wide screen the sun goes from the left to the right, on a phone it stays beside the headline', () => {
  const [early, noon, late] = [7, 13, 17.5].map((hour) => sunAt(hour, WIDE).x)
  assert.ok(early < noon && noon < late)
  for (const hour of EVERY_MINUTE) assert.ok(sunAt(hour, PHONE).x > 0.7 && moonAt(hour, PHONE).x > 0.7, `at ${hour}`)
})

test('the sun and the moon can stay lower on a wide screen, but not on a phone', () => {
  for (const place of [sunAt, moonAt]) {
    const [hour] = [13, 22].filter((time) => place(time, WIDE).up === 1)
    assert.ok(place(hour, WIDE, 0.7).y < place(hour, WIDE).y - 0.1 && place(hour, WIDE, 0.7).up === 1)
    assert.deepEqual(place(hour, PHONE, 0.7), place(hour, PHONE))
  }
})

test('the moon is up all night, also after midnight', () => {
  for (const shape of [WIDE, PHONE]) {
    assert.deepEqual([12, 15, 20, 23.99, 0, 4].map((hour) => moonAt(hour, shape).up), [0, 0, 1, 1, 1, 1])
    assert.ok(Math.abs(moonAt(23.999, shape).x - moonAt(0, shape).x) < 0.001)
  }
})

test('the sun and the moon move without a jump, and stay on the screen while they are up', () => {
  for (const place of [sunAt, moonAt]) {
    for (const shape of [WIDE, 0.5, PHONE]) {
      let before = place(23.99, shape)
      for (const hour of EVERY_MINUTE) {
        const now = place(hour, shape)
        if (now.up + before.up > 0) {
          assert.ok(Math.hypot(now.x - before.x, now.y - before.y) < 0.02, `${place.name} at ${hour}`)
          assert.ok(Math.abs(now.x) < 0.95 && now.y < 0.95, `${place.name} at ${hour}`)
        }
        before = now
      }
    }
  }
})

test('the moon is as full as it really is', () => {
  const isNear = (date, age) => {
    const away = Math.abs(moonAge(new Date(date)) - age)
    assert.ok(Math.min(away, 1 - away) < 0.03, `${date}: ${moonAge(new Date(date))}`)
  }
  isNear('2026-08-12T17:37Z', 0)   // a total eclipse of the sun
  isNear('2026-08-28T04:18Z', 0.5) // an eclipse of the moon
  isNear('2026-12-24T01:28Z', 0.5)
  isNear('1999-08-11T11:09Z', 0)   // before the new moon that everything is counted from
})
