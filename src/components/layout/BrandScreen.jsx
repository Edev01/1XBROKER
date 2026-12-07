import logo from '../../assets/datalou-logo.png'
import Island from '../town/Island'
import Sky from '../town/Sky'

/** Full-page navy screen with the logo. Used while loading and for setup problems. */
const BrandScreen = ({ title, children }) => (
  <div className="dark bg-navy">
    <div className="town-stage relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center text-white">
      <Sky />
      <Island name="welcome home" className="w-72" />
      <img src={logo} alt="Datalou" width="640" height="127" className="relative mt-4 h-10 w-auto" />
      {title ? <h1 className="relative mt-8 text-xl font-semibold">{title}</h1> : null}
      {children ? <div className="relative mt-2 max-w-md text-sm leading-6 text-slate-300">{children}</div> : null}
    </div>
  </div>
)

export const LoadingScreen = () => (
  <div role="status" aria-label="Loading Datalou">
    <BrandScreen>
      <span className="mt-6 block h-0.5 w-40 overflow-hidden rounded-full bg-steel" aria-hidden="true">
        <span className="block h-full w-1/3 animate-loadbar bg-accent" />
      </span>
    </BrandScreen>
  </div>
)

export const NotConfiguredScreen = () => (
  <BrandScreen title="Datalou is not connected to its server">
    <p>
      The server address is missing. Set <code className="text-accent">VITE_SCRAPPER_URL</code> in the hosting
      settings, then deploy again.
    </p>
  </BrandScreen>
)

export default BrandScreen
