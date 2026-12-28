import { isInApp } from './channel.js'

// The Android app makes the page smaller while the keyboard is on the screen, so that a form and its buttons stay in sight above it.
// A browser only covers a part of the page. What is not for typing should not look as if the screen itself had shrunk.

let [width, height] = [innerWidth, innerHeight]
let isUp = false

/** How high the screen is, together with what the keyboard covers. */
export const screenHeight = () => (isUp ? height : innerHeight)

export const isKeyboardUp = () => isUp

if (isInApp) {
  addEventListener('resize', () => {
    isUp = document.activeElement.matches('input') && innerWidth === width && innerHeight < height
    document.documentElement.toggleAttribute('data-keyboard', isUp)
    if (!isUp) [width, height] = [innerWidth, innerHeight]
  })
}
