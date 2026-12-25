import { useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import { ContextLost } from '@/ui/webgl'

/** Goes inside a Canvas. A lost WebGL context leaves an empty picture and no error, so this turns it into one for SceneBoundary. */
export function ContextGuard() {
  const gl = useThree((s) => s.gl)
  const [lost, setLost] = useState(false)
  useEffect(() => {
    const canvas = gl.domElement
    const lose = () => setLost(true)
    canvas.addEventListener('webglcontextlost', lose)
    // It may have gone while the view was still opening.
    if (gl.getContext().isContextLost()) lose()
    return () => canvas.removeEventListener('webglcontextlost', lose)
  }, [gl])
  if (lost) throw new ContextLost('The WebGL context was lost')
  return null
}
