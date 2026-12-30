import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { whatsappCommunity } from './community-link'
import { getStudentAction } from './student-availability'

const features = [
  {
    id: 'discover',
    label: 'Discover',
    status: 'In the app',
    title: 'See what’s nearby.',
    copy: 'Use Explore to search offers, places and brands. Filter by cafés, food, gyms and more, then browse the map around you.',
    image: 'product/explore',
    alt: 'Kouponly Explore map with student offer search and category filters',
    link: '/download',
    action: 'Get the Android app',
  },
  {
    id: 'save',
    label: 'Save',
    status: 'In the app',
    title: 'Make your student budget go further.',
    copy: 'Browse categories and check each offer’s eligibility, validity and redemption terms before you go.',
    image: 'product/home',
    alt: 'Kouponly app home screen showing browsing categories including food, beauty and fitness',
    link: '/download',
    action: 'Find deals in the app',
  },
  {
    id: 'earn',
    label: 'Earn',
    status: 'Creator interest open',
    title: 'Make something worth watching.',
    copy: 'Share the kind of content you make. The team can get in touch when a student creator brief fits your interests.',
    image: 'creator-preview',
    alt: 'Illustrative scene of two students reviewing camera footage',
    link: '/ugc-marketing#creators',
    action: 'Become a creator',
  },
  {
    id: 'community',
    label: 'Community',
    status: 'Available on WhatsApp',
    title: 'Get the word on what’s next.',
    copy: 'Join the Kouponly WhatsApp community for deal alerts and updates. We’re building more ways to get together in person.',
    image: 'community-preview',
    alt: 'Illustrative scene of friends catching up in a campus courtyard',
    link: whatsappCommunity,
    action: 'Join the WhatsApp community',
  },
] as const

export function ProductShowcase() {
  const [{ active, direction }, setSelection] = useState({
    active: 0,
    direction: '',
  })
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const indicator = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const tab = tabs.current[active]
    const marker = indicator.current
    if (!tab || !marker) return

    function updateIndicator() {
      if (!tab || !marker) return
      marker.style.setProperty('--motion-tab-x', `${tab.offsetLeft}px`)
      marker.style.setProperty('--motion-tab-y', `${tab.offsetTop}px`)
      marker.style.setProperty('--motion-tab-width', `${tab.offsetWidth}px`)
      marker.style.setProperty('--motion-tab-height', `${tab.offsetHeight}px`)
      marker.parentElement?.setAttribute('data-indicator-ready', '')
    }

    updateIndicator()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(updateIndicator)
    tabs.current.forEach((button) => {
      if (button) observer.observe(button)
    })
    if (marker.parentElement) observer.observe(marker.parentElement)
    return () => observer.disconnect()
  }, [active])

  function selectTab(index: number, nextDirection?: 'backward' | 'forward') {
    setSelection((previous) =>
      previous.active === index
        ? previous
        : {
            active: index,
            direction:
              nextDirection ?? (index < previous.active ? 'backward' : 'forward'),
          },
    )
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = features.length - 1
    const destinations: Record<string, number> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }
    const destination = destinations[event.key]
    if (destination === undefined) return

    event.preventDefault()
    const nextDirection =
      event.key === 'ArrowLeft'
        ? 'backward'
        : event.key === 'ArrowRight'
          ? 'forward'
          : undefined
    selectTab(destination, nextDirection)
    tabs.current[destination]?.focus()
  }

  return (
    <section className="life-product" id="product" aria-labelledby="product-title">
      <div className="life-wrap life-section">
        <div className="life-product-heading" data-motion="heading">
          <p className="life-kicker">The Kouponly app</p>
          <h2 id="product-title">
            Your student life.
            <br /> All in one place.
          </h2>
        </div>
        <div
          className="life-product-tabs"
          role="tablist"
          aria-label="Kouponly product features"
        >
          <span className="life-product-indicator" ref={indicator} aria-hidden="true" />
          {features.map((feature, index) => (
            <button
              key={feature.id}
              id={`tab-${feature.id}`}
              type="button"
              role="tab"
              ref={(element) => {
                tabs.current[index] = element
              }}
              aria-selected={active === index}
              aria-controls={`panel-${feature.id}`}
              tabIndex={active === index ? 0 : -1}
              onClick={() => selectTab(index)}
              onKeyDown={(event) => handleKey(event, index)}
            >
              {feature.label}
            </button>
          ))}
        </div>
        {features.map((feature, index) => (
          <div
            className="life-product-panel"
            key={feature.id}
            id={`panel-${feature.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${feature.id}`}
            hidden={active !== index}
            tabIndex={0}
            data-screen={index < 2}
            data-direction={active === index && direction ? direction : undefined}
          >
            {active === index && (
              <>
                <div className="life-product-info">
                  <p className="life-status">{feature.status}</p>
                  <h3>{feature.title}</h3>
                  <p>{feature.copy}</p>
                  <a className="life-text-link" href={feature.link}>
                    {feature.action}{' '}
                    <span className="life-arrow" aria-hidden="true">
                      ↗
                    </span>
                  </a>
                </div>
                <figure className="life-product-visual">
                  <img
                    src={`/lifestyle/${feature.image}.webp`}
                    alt={feature.alt}
                    loading="lazy"
                  />
                  {index === 0 && (
                    <span className="life-product-scroll-preview" aria-hidden="true">
                      Browse categories
                    </span>
                  )}
                  <figcaption>
                    {index < 2 ? 'Kouponly app screenshot' : 'Illustrative scene'}
                  </figcaption>
                </figure>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

const steps = [
  {
    name: 'Get Kouponly',
    copy: 'Download Kouponly on iOS or Android and follow the install steps.',
    image: 'download',
    alt: 'Kouponly download screen with the Android APK button',
  },
  {
    name: 'Unlock student benefits',
    copy: 'Create your account and follow the student verification instructions in the app.',
    image: 'profile',
    alt: 'Kouponly guest profile with a Create Account button',
  },
  {
    name: 'Find your next deal',
    copy: 'Start with a category you like and read the offer terms before heading out.',
    image: 'home',
    alt: 'Kouponly app showing categories for finding deals',
  },
]

export function ProductOnboarding() {
  const studentAction = getStudentAction()
  return (
    <section
      className="life-wrap life-section"
      id="how-it-works"
      aria-labelledby="steps-title"
    >
      <div className="life-section-heading">
        <h2 id="steps-title">Getting started is the easy part.</h2>
        <a className="life-action life-action--lime" href={studentAction.href}>
          {studentAction.label}{' '}
          <span className="life-arrow" aria-hidden="true">
            ↗
          </span>
        </a>
      </div>
      <ol className="life-onboarding" data-motion="steps">
        {steps.map((step) => (
          <li key={step.name}>
            <h3>{step.name}</h3>
            <p>{step.copy}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
