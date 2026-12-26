import { motion } from 'motion/react'
import { Fragment } from 'react'
import { SOFT } from '../ui/motion.js'

const WORD = { hidden: { y: '115%', rotate: 7 }, shown: { y: '0%', rotate: 0, transition: SOFT } }

/** A line of text whose words come up one after the other as soon as it is on screen. */
export default function Rise({ as = 'h2', text, className = 'site-title', ...props }) {
  const Line = motion[as]
  return (
    <Line
      className={className}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount: 0.5 }}
      transition={{ staggerChildren: 0.06 }}
      {...props}
    >
      {text.split(' ').map((word, index) => (
        <Fragment key={index}><span className="rise"><motion.span variants={WORD}>{word}</motion.span></span>{' '}</Fragment>
      ))}
    </Line>
  )
}
