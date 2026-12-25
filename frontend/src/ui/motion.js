// The way things move in this app, so that they all move alike.

export const SPRING = { type: 'spring', stiffness: 260, damping: 26 }
export const SOFT = { type: 'spring', stiffness: 120, damping: 20 }
export const BOUNCY = { type: 'spring', stiffness: 380, damping: 18 }

/** Cards arrive one after the other. Use it on the element around them, with CARD on each card. */
export const DECK = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.075, delayChildren: 0.05 } },
  gone: { transition: { staggerChildren: 0.025, staggerDirection: -1 } },
}

export const CARD = {
  hidden: { opacity: 0, y: 70, scale: 0.92 },
  shown: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 130, damping: 18, opacity: { duration: 0.35 } } },
  gone: { opacity: 0, y: -26, scale: 0.97, transition: { duration: 0.18, ease: 'easeIn' } },
}

/** Lines of text or rows inside a card. They wait until the card itself has landed. */
export const LINES = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.05, delayChildren: 0.3 } },
}

export const LINE = {
  hidden: { opacity: 0, x: 24 },
  shown: { opacity: 1, x: 0, transition: SOFT },
}
