// The moving pictures on the cards of the tour. They are made of the same parts as the app itself.

import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { lookOf } from '../categories.js'
import { money, thisYear } from '../format.js'
import { LiquidRing } from '../overview/KeptRing.jsx'
import Wheel from '../spending/Wheel.jsx'
import Counter from '../ui/Counter.jsx'
import Icon from '../ui/Icon.jsx'
import { BOUNCY, SPRING } from '../ui/motion.js'
import RollingNumber from '../ui/RollingNumber.jsx'
import { CATEGORIES, LABELS, LINES, MONTH, MONTH_BEFORE, NOW } from './samples.js'
import { useSteps } from './useSteps.js'

/** Whether it has been true before. What is only drawn from then on begins in front of the viewer. */
function useOnce(condition) {
  const [was, setWas] = useState(condition)
  if (condition && !was) setWas(true)
  return was || condition
}

const SHOW_NEXT_MS = 1500

/** The wheel, which points at one category after the other until somebody presses one. */
export function WheelPicture({ active }) {
  const begun = useOnce(active)
  const [picked, setPicked] = useState(null)
  const [isTouched, setIsTouched] = useState(false)

  useEffect(() => {
    if (!active || isTouched) return
    const timer = setTimeout(() => {
      const next = CATEGORIES.findIndex(({ code }) => code === picked) + 1
      setPicked(CATEGORIES[next]?.code ?? null)
    }, picked ? SHOW_NEXT_MS : 2 * SHOW_NEXT_MS)
    return () => clearTimeout(timer)
  }, [active, isTouched, picked])

  function pick(code) {
    setIsTouched(true)
    setPicked(code)
  }

  return begun && (
    <Wheel categories={CATEGORIES} labels={LABELS} now={MONTH} before={MONTH_BEFORE} period={NOW} picked={picked} onPick={pick} />
  )
}

const LINES_SHOWN = 5
const ROOM_FIRST = 0.17 // seconds in which the other lines move down for a new one
const LINE_MS = [...LINES.map(() => 1250), 2600]

/** Entries that are written down one after the other, with what is in hand after each. */
export function LedgerPicture({ active }) {
  const written = Math.min(LINES.length, useSteps(active, LINE_MS) + 1)
  const lines = LINES.slice(0, written).map((line, index) => ({
    ...line, inHand: LINES.slice(0, index + 1).reduce((sum, { amount }) => sum + amount, 0),
  }))
  return (
    <div className="passbook">
      <p className="passbook-total"><span>In hand</span><RollingNumber text={money(lines.at(-1).inHand)} /></p>
      <ul>
        <AnimatePresence initial={false} mode="popLayout">
          {lines.slice(-LINES_SHOWN).reverse().map(({ category, title, amount, inHand }) => (
            <motion.li
              key={title}
              layout
              initial={{ opacity: 0, y: -46, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{ ...SPRING, delay: ROOM_FIRST, layout: SPRING }}
            >
              <img src={lookOf(category).icon} alt="" />
              <span>{title}</span>
              <strong className={amount > 0 ? 'came-in' : undefined}>{amount > 0 ? '+' : '-'}{money(Math.abs(amount))}</strong>
              <small>{money(inHand)}</small>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  )
}

const REMINDER_MS = [1100, 1300, 1900, 700, 2600] // quiet, the bell rings, the reminder is there, it is pressed, it is paid

export function ReminderPicture({ active }) {
  const step = useSteps(active, REMINDER_MS)
  return (
    <div className="nudge">
      <div className="nudge-bell">
        <motion.span
          className="round-button bell"
          key={step === 1 ? 'rings' : 'hangs'}
          data-rings={step === 1 || undefined}
          animate={{ scale: step === 1 ? [1, 1.12, 1] : 1 }}
        >
          <Icon name="bell" />
          <AnimatePresence>
            {step >= 1 && step < 4 && (
              <motion.span
                className="bell-count"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                transition={BOUNCY}
              >
                1
              </motion.span>
            )}
          </AnimatePresence>
        </motion.span>
        {step === 1 && [0, 1, 2].map((wave) => <i key={wave} style={{ animationDelay: `${wave * 0.28}s` }} />)}
      </div>
      <AnimatePresence>
        {step >= 2 && (
          <motion.div
            className="nudge-card"
            initial={{ opacity: 0, y: -90, scale: 0.7, rotateX: 40 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, y: 40, scale: 0.9, transition: { duration: 0.2 } }}
            transition={SPRING}
          >
            <div>
              <img src={lookOf('HOUSING').icon} alt="" />
              <p><strong>House rent</strong><span>Due tomorrow</span></p>
              <strong>{money(18000)}</strong>
            </div>
            <motion.span
              className={`button wide ${step === 4 ? 'paid' : 'warm'}`}
              animate={{ scale: step === 3 ? 0.93 : 1 }}
              transition={BOUNCY}
            >
              <Icon name="check" />{step === 4 ? 'Paid' : 'Mark as paid'}
            </motion.span>
            {step === 3 && (
              <motion.i className="nudge-finger" initial={{ opacity: 0, scale: 2.4 }} animate={{ opacity: 1, scale: 1 }} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const GOAL = 500000
const WORTH = 336200
const LIGHTS = 9

/** The ring of a target, with lights that go on ahead to where the pace leads. */
export function GoalPicture({ active }) {
  const begun = useOnce(active)
  const share = WORTH / GOAL
  return (
    <div className="goal">
      <div className="goal-ring">
        <LiquidRing fill={begun ? share : 0} green={1}>
          {begun && (
            <svg className="target-lights" viewBox="-50 -50 100 100" aria-hidden="true">
              {Array.from({ length: LIGHTS }, (_, index) => {
                const angle = (share + 0.03 + (index / LIGHTS) * (1 - share - 0.03)) * 2 * Math.PI
                return (
                  <motion.circle
                    key={index}
                    cx={37.75 * Math.sin(angle)}
                    cy={-37.75 * Math.cos(angle)}
                    r="1.25"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ ...BOUNCY, delay: 1.3 + index * 0.09 }}
                  />
                )
              })}
            </svg>
          )}
          <p className="hero-kept">{begun && <Counter value={Math.round(share * 100)} format={(part) => `${part}%`} />}</p>
        </LiquidRing>
      </div>
      <div className="goal-words">
        <p>Target for {thisYear() + 1}</p>
        <p className="goal-amount"><strong>{money(WORTH)}</strong> of {money(GOAL)}</p>
        <motion.p
          className="tag verdict"
          data-verdict="On track"
          initial={{ opacity: 0, scale: 0.5 }}
          animate={begun ? { opacity: 1, scale: 1 } : undefined}
          transition={{ ...BOUNCY, delay: 2 }}
        >
          On track
        </motion.p>
      </div>
    </div>
  )
}
