/** Half the width and half the height of one lot, seen from the corner. */
export const W = 20
export const H = 10

/** A point in the town: `i` runs down to the right, `j` down to the left, `z` up. */
export const xy = (i, j, z = 0) => [(i - j) * W, (i + j) * H - z]
export const at = (i, j, z = 0) => xy(i, j, z).map((v) => v.toFixed(1)).join(' ')
export const shape = (...points) => `M${points.map((p) => at(...p)).join('L')}Z`
export const tile = (i, j, size = 1) => shape([i, j], [i + size, j], [i + size, j + size], [i, j + size])

/** The two walls we can see, and the top. */
export const box = (i0, i1, j0, j1, z0, z1) => ({
  left: shape([i0, j1, z0], [i1, j1, z0], [i1, j1, z1], [i0, j1, z1]),
  right: shape([i1, j1, z0], [i1, j0, z0], [i1, j0, z1], [i1, j1, z1]),
  top: shape([i0, j0, z1], [i1, j0, z1], [i1, j1, z1], [i0, j1, z1]),
})

/** Window panes on those two walls. */
export const panes = (i0, i1, j0, j1, from, to, gap, across) => {
  let d = ''
  const size = gap * 0.5
  for (let z = from; z + size <= to; z += gap) {
    for (let k = 0; k < across; k += 1) {
      const a = (k + 0.25) / across
      const b = (k + 0.75) / across
      d += shape([i0 + (i1 - i0) * a, j1, z], [i0 + (i1 - i0) * b, j1, z], [i0 + (i1 - i0) * b, j1, z + size], [i0 + (i1 - i0) * a, j1, z + size])
      d += shape([i1, j0 + (j1 - j0) * a, z], [i1, j0 + (j1 - j0) * b, z], [i1, j0 + (j1 - j0) * b, z + size], [i1, j0 + (j1 - j0) * a, z + size])
    }
  }
  return d
}
