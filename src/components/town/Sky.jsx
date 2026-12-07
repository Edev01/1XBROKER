const CLOUD = 'M18 40a14 14 0 0 1 2-28 20 20 0 0 1 37-4 15 15 0 0 1 24 10 11 11 0 0 1 1 22Z'
const CLOUDS = [['5%', 96, 70, -12], ['11%', 64, 95, -58], ['2%', 130, 120, -90]]
const STARS = [[6, 18], [14, 52], [22, 12], [31, 38], [39, 8], [47, 30], [56, 14], [63, 44], [71, 9], [79, 34], [88, 58], [95, 22]]

/** Drifting clouds by day. Stars, the moon and a shooting star at night. */
const Sky = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <div className="dark:hidden">
      {CLOUDS.map(([top, width, seconds, delay]) => (
        <div key={top} className="sky-cloud" style={{ top, animationDuration: `${seconds}s`, animationDelay: `${delay}s` }}>
          <svg viewBox="0 0 96 42" width={width}><path d={CLOUD} /></svg>
        </div>
      ))}
    </div>
    <div className="hidden dark:block">
      {STARS.map(([x, y], i) => <span key={x} className="sky-star" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -370}ms` }} />)}
      <svg viewBox="0 0 40 40" className="sky-moon"><path d="M24 5a15 15 0 1 0 11 25A13 13 0 0 1 24 5Z" /></svg>
      <span className="sky-comet" />
    </div>
  </div>
)

export default Sky
