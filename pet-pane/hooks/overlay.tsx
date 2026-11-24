import type { ClientModule } from 'claude-code'

// A clear region laid over the pet. Its pointer and keys go to the hooks module, which reacts: the pet looks
// toward the pointer, and a click or Enter pets it. Keys arrive only after a click gives the region the focus.
const Overlay: ClientModule<{ cols: number; rows: number }, true> = (props, surface) => {
  if (surface.state === undefined) {
    surface.onPointer(ev => surface.post({ kind: 'pointer', type: ev.type, x: ev.x, cols: props.cols }))
    surface.onKey(ev => surface.post({ kind: 'key', key: ev.key }))
    surface.setState(true)
  }
  return <surface.elements.Box width={props.cols} height={props.rows} />
}
export default Overlay
