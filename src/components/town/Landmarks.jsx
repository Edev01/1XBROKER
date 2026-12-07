import { cn } from '../../lib/cn'

/** A signal mast. Waves leave it while it works. `tone` is success, warning or danger. The words beside it say the same. */
export const Mast = ({ tone }) => (
  <svg viewBox="0 0 72 64" className={cn('landmark', `landmark-${tone}`)} aria-hidden="true">
    <ellipse cx="36" cy="58" rx="26" ry="5" className="town-land" />
    <path d="M36 20L26 58M36 20L46 58M32 35h8M30 43h12M28 51h16M32 35l10 8M30 43l14 8" className="mast-frame" />
    {tone === 'danger' ? <path d="M50 10l10 10M60 10L50 20" className="mast-off" /> : [0, 1, 2].map((k) => (
      <path key={k} d={`M${28 - k * 7} ${12 - k * 3}q${-5 - k} ${6 + k * 3} 0 ${12 + k * 6}M${44 + k * 7} ${12 - k * 3}q${5 + k} ${6 + k * 3} 0 ${12 + k * 6}`} className="mast-wave" style={{ animationDelay: `${k * 260}ms` }} />
    ))}
    <circle cx="36" cy="18" r="4.5" className="mast-light" />
  </svg>
)

/** A letter box. The flag goes up when something is waiting. */
export const LetterBox = ({ waiting }) => (
  <svg viewBox="0 0 72 64" className="landmark" aria-hidden="true">
    <ellipse cx="36" cy="58" rx="26" ry="5" className="town-land" />
    <rect x="33" y="38" width="6" height="20" className="letter-post" />
    <path d="M14 40V26a10 10 0 0 1 20 0v14Z" className="letter-front" />
    <path d="M24 16h24a10 10 0 0 1 10 10v14H34V26a10 10 0 0 0-10-10Z" className="letter-side" />
    <path d="M18.5 28h11" className="letter-slot" />
    {waiting ? <g className="letter-mail"><rect x="4" y="22" width="17" height="11" rx="1.5" /><path d="M4.5 23l8 5.500 8-5.500" /></g> : null}
    <path d="M46 30h14v-6h-7v3h-7Z" className={cn('letter-flag', waiting && 'letter-flag-up')} />
  </svg>
)
