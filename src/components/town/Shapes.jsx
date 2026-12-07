import { at, box, panes, shape, xy } from './iso'

const Walls = ({ left, right, top }) => (
  <>
    <path d={left} className="town-wall-left" />
    <path d={right} className="town-wall-right" />
    {top ? <path d={top} className="town-roof" /> : null}
  </>
)

const House = ({ i, j, tall }) => {
  const [i0, i1, j0, j1] = [i + 0.14, i + 0.86, j + 0.16, j + 0.84]
  const z = 9 + tall * 10
  const ridge = z + 8
  const mid = (j0 + j1) / 2
  const { left, right } = box(i0, i1, j0, j1, 0, z)
  return (
    <>
      <Walls left={left} right={right} />
      <path d={panes(i0, i1, j0, j1, 3, z, 8, 2)} className="town-pane" />
      <path d={shape([i0, j0, z], [i1, j0, z], [i1, mid, ridge], [i0, mid, ridge])} className="town-roof-shade" />
      <path d={shape([i1, j0, z], [i1, j1, z], [i1, mid, ridge])} className="town-wall-right" />
      <path d={shape([i0 - 0.04, j1 + 0.05, z - 1], [i1 + 0.04, j1 + 0.05, z - 1], [i1 + 0.04, mid, ridge], [i0 - 0.04, mid, ridge])} className="town-roof" />
    </>
  )
}

const Plot = ({ i, j }) => {
  const [i0, i1, j0, j1] = [i + 0.1, i + 0.9, j + 0.1, j + 0.9]
  return (
    <>
      <path d={shape([i0, j0], [i1, j0], [i1, j1], [i0, j1])} className="town-plot" />
      <path d={`M${at(i + 0.5, j + 0.5)}L${at(i + 0.5, j + 0.5, 10)}`} className="town-post" />
      <path d={shape([i + 0.25, j + 0.5, 7], [i + 0.75, j + 0.5, 7], [i + 0.75, j + 0.5, 14], [i + 0.25, j + 0.5, 14])} className="town-roof" />
    </>
  )
}

const Flat = ({ i, j, tall }) => {
  const size = [i + 0.16, i + 0.84, j + 0.16, j + 0.84]
  const z = 30 + tall * 26
  return (
    <>
      <Walls {...box(...size, 0, z)} />
      <path d={panes(...size, 4, z - 2, 7, 3)} className="town-pane" />
    </>
  )
}

const Commercial = ({ i, j, tall }) => {
  const size = [i + 0.06, i + 0.94, j + 0.1, j + 0.9]
  const z = 17 + tall * 12
  const sign = box(...size, z - 6, z - 1)
  return (
    <>
      <Walls {...box(...size, 0, z)} />
      <path d={panes(...size, 2, z - 7, 9, 2)} className="town-pane" />
      <path d={sign.left} className="town-roof" />
      <path d={sign.right} className="town-roof-shade" />
    </>
  )
}

const Other = ({ i, j, tall }) => <Walls {...box(i + 0.18, i + 0.82, j + 0.18, j + 0.82, 0, 8 + tall * 8)} />

const SHAPES = [House, Plot, Flat, Commercial, Other]

/** One building on a lot. `kind` is the place of its type in every list of types. Coloured by --tone. */
export const Structure = ({ kind, ...lot }) => {
  const Shape = SHAPES[kind]
  return <Shape {...lot} />
}

export const Tree = ({ i, j, size }) => {
  const [x, y] = xy(i + 0.5, j + 0.5)
  return (
    <g>
      <ellipse cx={x} cy={y} rx={size * 0.9} ry={size * 0.4} className="town-shadow" />
      <path d={`M${x} ${y}v${-size}`} className="town-trunk" />
      <circle cx={x} cy={y - size * 1.6} r={size} className="town-tree" />
      <circle cx={x - size * 0.25} cy={y - size * 1.85} r={size * 0.6} className="town-tree-light" />
    </g>
  )
}

/** The pin from the logo, standing on the given point. */
export const Pin = () => (
  <path className="town-pin" fillRule="evenodd" d="M0 0C-3-5-6.5-8-6.5-12.3a6.5 6.5 0 1 1 13 0C6.5-8 3-5 0 0ZM0-9.7a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z" />
)
