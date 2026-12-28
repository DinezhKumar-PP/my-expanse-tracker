import { screenHeight } from '../android/keyboard.js'
import coinUrl from '../art/income.webp'
import { prefersStillness, shore, touchWater } from '../scene/sky.js'

const FALL = 1500 // pixels per second, per second
const DROPS = 7

/** Drops a coin into the lake, from the top of the screen or from where somebody pressed. */
export function dropCoin(x = innerWidth * (0.06 + 0.88 * Math.random()), from = -70) {
  const lake = document.querySelector('.scene')
  if (!lake || prefersStillness()) return
  const depth = 0.12 + Math.random() * 0.62 // 0 is the far shore
  const water = screenHeight() * (1 - shore() * (1 - depth))
  const start = Math.min(from, water - 60)
  const size = 1 + depth * 0.8

  const coin = new Image()
  coin.src = coinUrl
  coin.alt = ''
  coin.className = 'falling-coin'
  lake.append(coin)
  const turn = (Math.random() - 0.5) * 900
  const fall = coin.animate([
    { transform: `translate(${x}px, ${start}px) scale(${size}) rotate(0deg)` },
    { transform: `translate(${x}px, ${water}px) scale(${size}) rotate(${turn}deg)` },
  ], { duration: Math.sqrt((2 * (water - start)) / FALL) * 1000, easing: 'cubic-bezier(0.45, 0, 0.9, 0.55)', fill: 'forwards' })

  fall.onfinish = () => {
    coin.remove()
    touchWater(0.7 + depth * 0.5, x / (innerWidth / 2) - 1, depth)
    for (let index = 0; index < DROPS; index++) splash(lake, x, water, index)
  }
}

function splash(lake, x, water, index) {
  const drop = document.createElement('i')
  drop.className = 'falling-drop'
  lake.append(drop)
  const side = (index - (DROPS - 1) / 2) * 11 + (Math.random() - 0.5) * 10
  const height = 26 + Math.random() * 34
  drop.animate([
    { transform: `translate(${x}px, ${water}px) scale(1)`, opacity: 1 },
    { transform: `translate(${x + side * 0.7}px, ${water - height}px) scale(0.9)`, opacity: 0.9, offset: 0.42 },
    { transform: `translate(${x + side * 1.3}px, ${water + 4}px) scale(0.3)`, opacity: 0 },
  ], { duration: 560 + Math.random() * 160, easing: 'ease-out' }).onfinish = () => drop.remove()
}
