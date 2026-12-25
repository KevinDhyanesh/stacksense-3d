import { Component, type ReactNode } from 'react'
import { ContextLost, hasWebGL } from './webgl'

/** Seconds between looks for WebGL after it was lost. */
const LOOKS = [2, 5, 15, 30, 60]
/** A graphics card that keeps failing would make the picture jump back and forth, so then it stays with the fallback. */
const MOST_LOSSES = 3

interface Props { fallback: ReactNode; onChange?: (failed: boolean) => void; children: ReactNode }

/**
 * Stands around a 3D view and shows `fallback` in its place when WebGL is missing or fails.
 * Without this the view throws and React takes the whole page away.
 * If WebGL stopped while the view was open (a driver restart, for example), the view returns once WebGL does.
 */
export class SceneBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  private losses = 0
  private looks = 0
  private timer = 0

  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch(error: unknown) {
    this.props.onChange?.(true)
    if (!(error instanceof ContextLost) || ++this.losses >= MOST_LOSSES) return
    this.looks = 0
    this.wait()
  }

  componentWillUnmount() { clearTimeout(this.timer) }

  private wait() {
    clearTimeout(this.timer)
    if (this.looks >= LOOKS.length) return
    this.timer = window.setTimeout(() => {
      if (!hasWebGL()) return this.wait()
      this.setState({ failed: false })
      this.props.onChange?.(false)
    }, LOOKS[this.looks++] * 1000)
  }

  render() { return this.state.failed ? this.props.fallback : this.props.children }
}
