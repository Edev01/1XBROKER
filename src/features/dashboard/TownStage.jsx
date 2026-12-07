import { useEffect, useRef } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import Sky from '../../components/town/Sky'
import { IconButton } from '../../components/ui'
import { cn } from '../../lib/cn'
import { greetingFor, longDate } from './greeting'

/** Ways out of a neighbourhood. They sit on the town itself, so they are always beside what you are looking at. */
const TownNav = ({ backLabel, onBack, onStep }) => {
  const back = useRef(null)
  // The button that opened the area is gone, so the keyboard carries on from here. The page must not jump.
  useEffect(() => { back.current?.focus({ preventScroll: true }) }, [])
  return (
    <div className="town-nav absolute inset-x-0 top-2 z-20 flex items-center justify-between gap-2 px-3 lg:left-auto lg:right-0 lg:top-0 lg:px-0">
      <button ref={back} type="button" onClick={onBack} className="flex h-11 items-center gap-2 rounded-full bg-primary pl-4 pr-5 text-sm font-medium text-white shadow-lg transition hover:bg-primary-hover active:scale-[0.97]">
        <ArrowLeft className="size-5" aria-hidden="true" />{backLabel}
      </button>
      {onStep ? (
        <div className="flex rounded-full border border-line bg-surface p-0.5 shadow-lg">
          <IconButton icon={ChevronLeft} label="Previous neighbourhood" className="!rounded-full" onClick={() => onStep(-1)} />
          <IconButton icon={ChevronRight} label="Next neighbourhood" className="!rounded-full" onClick={() => onStep(1)} />
        </div>
      ) : null}
    </div>
  )
}

/**
 * Dashboard banner with a town in it. `headline` is the main figure, `side` the list or the open neighbourhood.
 * `open` is the neighbourhood the camera is in, if any. `bar` floats over the lower edge.
 */
const TownStage = ({ label, user, headline, side, town, caption, controls, bar, open, backLabel, onBack, onStep }) => {
  useEffect(() => {
    if (!open) return undefined
    // On the window, because clicking a building leaves nothing focused. Dialogs handle their own Escape.
    const onKey = (event) => { if (event.key === 'Escape' && !event.defaultPrevented) onBack() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onBack])

  return (
    <>
      <section aria-label={label} className="town-stage relative overflow-hidden text-ink">
        <Sky />
        {/* Keeps the figures readable when the camera moves in */}
        <div className={cn('town-scrim', open && 'town-scrim-on')} aria-hidden="true" />
        <div className="mx-auto max-w-[1600px] px-5 pb-14 pt-7 sm:px-8 lg:px-12">
          <div className="grid gap-x-8 lg:min-h-[35rem] lg:grid-cols-[21rem_minmax(0,1fr)]">
            {/* On small screens the town comes between the figures and the details of an area */}
            <div className="contents lg:relative lg:z-10 lg:block lg:min-w-0">
              <div className="relative z-10 min-w-0">
                <p className="banner-enter text-sm text-muted">{longDate()}</p>
                <h1 style={{ '--step': 1 }} className="banner-enter mt-1 text-2xl font-semibold tracking-tight">{greetingFor(user)}</h1>
                <div style={{ '--step': 2 }} className="banner-enter mt-4 min-h-24">{headline}</div>
              </div>
              <div key={open?.key || 'all'} className={cn('town-side relative z-10 mt-4 min-w-0', open && 'order-last')}>{side}</div>
            </div>
            <div className="relative mt-6 min-w-0 max-lg:-mx-5 max-lg:overflow-hidden max-lg:px-5 max-lg:pt-14 sm:max-lg:-mx-8 sm:max-lg:px-8 lg:mt-0 lg:self-stretch">
              {open ? <TownNav backLabel={backLabel} onBack={onBack} onStep={onStep} /> : null}
              <div className="lg:flex lg:h-full lg:items-center"><div className="w-full">{town}</div></div>
              {caption && !open ? <p className="mt-3 text-sm text-muted lg:absolute lg:bottom-4 lg:left-0 lg:mt-0 lg:w-56">{caption}</p> : null}
            </div>
          </div>
          {controls}
        </div>
      </section>
      <div className="content-enter relative z-30 -mt-9 px-4 sm:px-6">{bar}</div>
    </>
  )
}

export default TownStage
