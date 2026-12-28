import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { Fragment, useRef } from 'react'
import { lookOf } from '../categories.js'

// What stands before a colon is the picture of a category
const TEXT = 'You remember the HOUSING:rent. You forget the EATING_OUT:burger, the TRANSPORT:taxi '
  + 'and what you ordered at SHOPPING:midnight. That is where it goes.'
const WORDS = TEXT.split(' ').map((word) => word.split(':').reverse())
const LIGHTS_UP = 0.09 // the part of the way in which one word lights up

/** A thought in large words that light up one by one as the page is scrolled. */
export default function Forgotten() {
  const place = useRef(null)
  const { scrollYProgress } = useScroll({ target: place, offset: ['start 0.82', 'end 0.5'] })
  const still = useReducedMotion()
  return (
    <section className="site-part">
      <p ref={place} className="forgotten site-words">
        {WORDS.map(([word, category], index) => (
          <Fragment key={index}>
            <Word word={word} category={category} read={scrollYProgress} index={index} still={still} />{' '}
          </Fragment>
        ))}
      </p>
    </section>
  )
}

function Word({ word, category, read, index, still }) {
  const from = (index / WORDS.length) * (1 - LIGHTS_UP)
  const light = useTransform(read, [from, from + LIGHTS_UP], [0.17, 1])
  const size = useTransform(read, [from, from + LIGHTS_UP * 0.7, from + LIGHTS_UP * 1.4], [0, 1.3, 1])
  const turn = useTransform(read, [from, from + LIGHTS_UP * 1.4], [-80, 0])
  return (
    <span>
      {category && (
        <motion.img src={lookOf(category).icon} alt="" style={still ? undefined : { scale: size, rotate: turn }} />
      )}
      <motion.span style={still ? undefined : { opacity: light }}>{word}</motion.span>
    </span>
  )
}
