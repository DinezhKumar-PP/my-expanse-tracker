import { Component } from 'react'

/** If something on the page breaks, this shows a way to continue instead of an empty page. */
export default class Safety extends Component {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="startup" role="alert">
        <div className="glass card">
          <h2>This page stopped working</h2>
          <p>Your entries are safe. Reload the page to continue.</p>
          <button type="button" className="button warm wide" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    )
  }
}
