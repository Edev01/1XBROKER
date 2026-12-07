/** How high each kind of building is: the lowest, and what `tall` adds. In the order of the property types. */
const HEIGHTS = [[19, 10], [16, 0], [32, 26], [19, 12], [10, 8]]

export const heightOf = (kind, tall = 0) => HEIGHTS[kind][0] + HEIGHTS[kind][1] * tall
