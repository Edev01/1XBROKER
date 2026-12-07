import Scene from './Scene'

const STRIPES = [0, 1, 2, 3, 4, 5, 6, 7]

/** A shop with the icon on its sign. The lights come on and the door opens when its link is pointed at. */
const Shopfront = ({ icon: Icon, order = 0 }) => (
  <Scene>
    <svg viewBox="-40 0 220 92" className="block w-full">
      <rect x="-40" y="82" width="220" height="10" className="town-road" />
      <path d="M-40 87H180" className="town-lane" />
      {[-22, 160].map((x) => (
        <g key={x} transform={`translate(${x} 82)`}>
          <path d="M0 0v-12" className="town-trunk" />
          <circle cy="-17" r="9" className="town-tree" />
          <circle cx="-2" cy="-19" r="5" className="town-tree-light" />
        </g>
      ))}
      <g className="town-rise" style={{ animationDelay: `${120 + order * 110}ms` }}>
        <path d="M126 24l7-5v58l-7 5Z" className="shop-side" />
        <path d="M14 24l7-5h112l-7 5Z" className="town-roof" />
        <rect x="14" y="24" width="112" height="58" className="shop-wall" />
        <rect x="24" y="53" width="54" height="21" rx="1.5" className="shop-window" />
        <path d="M51 53v21M24 63.5h54" className="shop-bars" />
        <rect x="90" y="50" width="22" height="32" className="shop-light" />
        <g className="shop-door"><rect x="90" y="50" width="22" height="32" /><circle cx="107" cy="67" r="1.6" /></g>
        {STRIPES.map((k) => <path key={k} d={`M${12 + k * 14.5} 33h14.5v9a7.25 6 0 0 1-14.5 0Z`} className={k % 2 ? 'shop-stripe' : 'town-roof'} />)}
      </g>
      <g className="shop-sign" style={{ animationDelay: `${420 + order * 110}ms` }}>
        <path d="M58 30V20M82 30V20" className="shop-chain" />
        <rect x="48" y="2" width="44" height="24" rx="6" />
        <Icon x="61.5" y="5.5" width="17" height="17" strokeWidth="2" />
      </g>
    </svg>
  </Scene>
)

export default Shopfront
