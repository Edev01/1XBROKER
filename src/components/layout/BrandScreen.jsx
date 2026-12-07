import logo from '../../assets/datalou-logo.png'

/** Full-page navy screen with the logo. Used while loading and for setup problems. */
const BrandScreen = ({ title, children }) => (
  <div className="brand-bands flex min-h-dvh flex-col items-center justify-center px-6 text-center text-white">
    <img src={logo} alt="Datalou" width="640" height="127" className="h-12 w-auto" />
    {title ? <h1 className="mt-8 text-xl font-semibold">{title}</h1> : null}
    {children ? <div className="mt-2 max-w-md text-sm leading-6 text-slate-300">{children}</div> : null}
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
