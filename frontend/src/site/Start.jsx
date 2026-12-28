import Orbit from './Orbit.jsx'
import Rise from './Rise.jsx'

/** The last screen. By now it is day. */
export default function Start({ children }) {
  return (
    <section className="start" id="start" aria-labelledby="start-title">
      <Orbit className="start-orbit" height={0.4} />
      <div className="start-words site-words">
        <Rise id="start-title" text="Start with today’s tea." />
        <p className="site-text">Write down one thing you bought today. The pictures do the rest.</p>
        {children}
      </div>
    </section>
  )
}
