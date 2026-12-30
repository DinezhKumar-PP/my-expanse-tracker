// What each category looks like. The backend decides which categories there are and what they are called.

import bills from './art/bills.webp'
import eatingOut from './art/eating_out.webp'
import education from './art/education.webp'
import emi from './art/emi.webp'
import entertainment from './art/entertainment.webp'
import groceries from './art/groceries.webp'
import health from './art/health.webp'
import housing from './art/housing.webp'
import income from './art/income.webp'
import other from './art/other.webp'
import pocketMoney from './art/pocket_money.webp'
import savings from './art/savings.webp'
import shopping from './art/shopping.webp'
import transport from './art/transport.webp'
import travel from './art/travel.webp'

// In this order, neighbours stay easy to tell apart for colour-blind people too. On the wheel the last is next to
// the first. Check again when changing one.
const LOOKS = {
  HOUSING: { icon: housing, color: '#e23c0d' },
  GROCERIES: { icon: groceries, color: '#58b655' },
  EATING_OUT: { icon: eatingOut, color: '#cd5971' },
  TRANSPORT: { icon: transport, color: '#b48b08' },
  BILLS: { icon: bills, color: '#4d82df' },
  SHOPPING: { icon: shopping, color: '#cc4aab' },
  HEALTH: { icon: health, color: '#1bb690' },
  EDUCATION: { icon: education, color: '#906cdf' },
  TRAVEL: { icon: travel, color: '#1fabd1' },
  ENTERTAINMENT: { icon: entertainment, color: '#af5ae5' },
  POCKET_MONEY: { icon: pocketMoney, color: '#2f7d1c' },
  EMI: { icon: emi, color: '#4f49ff' },
  OTHER: { icon: other, color: '#cb9128' },

  // These two are not on the wheel, because nothing of them is spent.
  SAVINGS: { icon: savings, color: '#0f9d63' },
  INCOME: { icon: income, color: '#ffb84d' },
}

/** A category the backend has gained since looks like "Other". */
export const lookOf = (category) => LOOKS[category] ?? LOOKS.OTHER
