import { Component, type ReactNode } from 'react'

/**
 * Stands around a 3D view. A browser without WebGL (old, or locked down by an office) makes the view throw,
 * and React would then take the whole page away. This keeps the page and shows `fallback` in place of the view.
 */
export class SceneBoundary extends Component<{ fallback: ReactNode; onFail?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFail?.() }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}
