/** 'Behind', 'On track' or 'Ahead' (see targets.js), or nothing as long as nobody knows. */
export default function Verdict({ children }) {
  return children && <span className="tag verdict" data-verdict={children}>{children}</span>
}
