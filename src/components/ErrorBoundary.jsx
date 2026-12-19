import { Component } from 'react'

export class AppErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div className="center-screen">
          <h2>Something went wrong</h2>
          <p className="muted">Please refresh the page, or open this link in Chrome or Safari.</p>
          <button type="button" className="btn primary" onClick={() => location.reload()}>
            Reload page
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export class SceneBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed) return this.props.fallback
    return this.props.children
  }
}
