import { AnimatePresence, motion } from 'motion/react'

const DIGITS = [...'0123456789']
const ROLL = { type: 'spring', stiffness: 90, damping: 17, mass: 0.9 }

/** Text whose digits roll like the wheels of a cash register. Places are counted from the right. */
export default function RollingNumber({ text }) {
  const signs = [...text]
  return (
    <span className="rolling">
      <span className="visually-hidden">{text}</span>
      <span className="rolling-signs" aria-hidden="true">
        <AnimatePresence initial={false} mode="popLayout">
          {signs.map((sign, index) => {
            const place = signs.length - index
            return (
              <motion.span
                key={DIGITS.includes(sign) ? place : `${sign}${place}`}
                layout="position"
                className={DIGITS.includes(sign) ? 'wheel-window' : undefined}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={ROLL}
              >
                {DIGITS.includes(sign) ? <Wheel digit={Number(sign)} delay={index * 0.05} /> : sign}
              </motion.span>
            )
          })}
        </AnimatePresence>
      </span>
    </span>
  )
}

function Wheel({ digit, delay }) {
  return (
    <motion.span
      className="wheel-digits"
      initial={{ y: '0%' }}
      animate={{ y: `${digit * -10}%` }}
      transition={{ ...ROLL, delay }}
    >
      {DIGITS.map((name) => <span key={name}>{name}</span>)}
    </motion.span>
  )
}
