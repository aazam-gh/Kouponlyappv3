import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PublicPage } from './Lifestyle'
import {
  publishedEvents,
  previewEvent,
  isUpcoming,
  isRegistrationOpen,
  eventDate,
  type KouponlyEvent,
} from './events'
import { whatsappCommunity } from './community-link'
import { track } from './lib/enquiry'
import './events.css'

function RSVPForm({ event }: { event: KouponlyEvent }) {
  const [token, setToken] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const captcha = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const sending = useRef(false)
  const confirmation = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (status === 'success') confirmation.current?.focus()
  }, [status])
  const local = import.meta.env.DEV
  useEffect(() => {
    if (local) return
    let disposed = false
    const render = () => {
      if (disposed || !captcha.current || !window.turnstile || widget.current !== null)
        return
      widget.current = window.turnstile.render(captcha.current, {
        sitekey: '0x4AAAAAAFSnYhXbadK8llya',
        callback: (value) => setToken(value),
        'expired-callback': () => setToken(''),
        'error-callback': () => {
          setToken('')
          setMessage('Verification could not load. Please reload the page.')
          setStatus('error')
        },
      })
    }
    const fail = () => {
      if (!disposed) {
        setMessage('Verification could not load. Please reload the page.')
        setStatus('error')
      }
    }
    let script: HTMLScriptElement | null = null
    if (window.turnstile) render()
    else {
      script = document.querySelector(
        'script[src*="challenges.cloudflare.com/turnstile"]',
      )
      if (!script) {
        script = document.createElement('script')
        script.src =
          'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.async = true
        document.head.append(script)
      }
      script.addEventListener('load', render)
      script.addEventListener('error', fail)
    }
    return () => {
      disposed = true
      script?.removeEventListener('load', render)
      script?.removeEventListener('error', fail)
      if (widget.current !== null) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [local])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sending.current || (!local && !token)) return
    sending.current = true
    setStatus('sending')
    setMessage('')
    try {
      const res = await fetch('/api/rsvp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(e.currentTarget)),
          eventId: event.id,
          token,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok)
        throw new Error(data.error || 'Could not register. Please try again.')
      setStatus('success')
      setMessage(
        data.preview
          ? 'Test registration complete. A preview confirmation was generated locally; no email was sent.'
          : 'Your RSVP is confirmed. Check your inbox (and spam folder) for your confirmation email. Show that email at the event entrance.',
      )
    } catch (err) {
      setStatus('error')
      setMessage(
        err instanceof Error ? err.message : 'Could not register. Please try again.',
      )
      setToken('')
      if (widget.current !== null) window.turnstile?.reset(widget.current)
    } finally {
      sending.current = false
    }
  }

  if (status === 'success')
    return (
      <div className="kp-rsvp-success" role="status" tabIndex={-1} ref={confirmation}>
        <h3>RSVP confirmed.</h3>
        <p>{message}</p>
      </div>
    )

  return (
    <form className="kp-form kp-rsvp-form" onSubmit={submit}>
      <div className="kp-form-grid">
        <label>
          Full name
          <input name="name" autoComplete="name" required maxLength={100} />
        </label>
        <label>
          Email address
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
          />
        </label>
        <label>
          Phone number
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            maxLength={40}
            onChange={(e) => {
              const val = e.currentTarget.value
              const digits = val.replace(/\D/g, '')
              e.currentTarget.setCustomValidity(
                val &&
                  (!/^\+?[0-9 ()-]+$/.test(val) ||
                    digits.length < 7 ||
                    digits.length > 15)
                  ? 'Enter a valid phone number.'
                  : '',
              )
            }}
          />
        </label>
        <label>
          College or university
          <input name="college" autoComplete="organization" required maxLength={160} />
        </label>
      </div>
      <div className="kp-honeypot" aria-hidden="true">
        <label>
          Leave blank
          <input name="honeypot" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p className="kp-note">
        We use your details to manage your RSVP and check-in.{' '}
        <a href="/privacy">Privacy policy</a>. You must show your confirmation email at
        the event entrance.
      </p>
      {!local && <div ref={captcha} />}
      <button
        type="submit"
        className="kp-btn kp-btn--primary"
        disabled={status === 'sending' || (!local && !token)}
      >
        {status === 'sending' ? 'Confirming…' : 'Confirm RSVP'}
      </button>
      {status === 'error' && (
        <p className="kp-form-error" role="alert">
          {message}
        </p>
      )}
    </form>
  )
}

export function EventsPage() {
  const [demo, setDemo] = useState<KouponlyEvent | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [now, setNow] = useState(0)
  const rsvpHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const frame = requestAnimationFrame(() => {
      update()
      if (
        import.meta.env.DEV &&
        new URLSearchParams(window.location.search).get('preview') === '1'
      )
        setDemo(previewEvent())
    })
    const timer = window.setInterval(update, 60_000)
    return () => {
      cancelAnimationFrame(frame)
      window.clearInterval(timer)
    }
  }, [])
  useEffect(() => {
    if (selected) rsvpHeading.current?.focus()
  }, [selected])
  // Server-render the published list; filter against current time after hydration.
  const upcoming = (demo ? [demo] : publishedEvents).filter((event) =>
    isUpcoming(event, now),
  )
  return (
    <PublicPage path="/events">
      <main className="kp-events kw-page">
        <section className="kw-page-hero kp-events-hero">
          <div>
            <p className="kw-kicker">Student events</p>
            <h1>Get together.</h1>
            <p>
              Discover Kouponly gatherings, meet students and find your next shared
              experience.
            </p>
            <div className="kw-actions">
              <a className="kw-button kw-button-lime" href="#upcoming">
                See upcoming events
              </a>
            </div>
          </div>
          <img
            src="/lifestyle/community/app-1280.webp"
            alt="Students sharing the Kouponly app at the first Kochi meetup"
            width="1280"
            height="720"
          />
        </section>
        <section
          id="upcoming"
          className="kp-section kp-event-list"
          aria-label="Upcoming events"
        >
          <div className="kp-container">
            {demo && (
              <p className="kp-preview-event-note">
                Local test only. This event is not published and no real emails are sent.
              </p>
            )}
            {upcoming.length === 0 ? (
              <div className="kp-event-empty">
                <figure>
                  <img
                    src="/lifestyle/community/friends-1280.webp"
                    alt="Students at our previous community event"
                    width="1280"
                    height="720"
                  />
                  <figcaption>Our first community event in Kochi.</figcaption>
                </figure>
                <div>
                  <h2>Nothing scheduled yet.</h2>
                  <p>
                    Our first Kochi meetup brought students together at ViiBee The Cafe
                    for activities and conversations about student life. Join the WhatsApp
                    community or follow us on Instagram to hear about the next meetup.
                  </p>
                  <div className="kp-actions">
                    <a
                      className="kp-btn kp-btn--primary"
                      href={whatsappCommunity}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => track('whatsapp_click')}
                    >
                      Join the WhatsApp community
                    </a>
                    <a
                      className="kp-btn kp-btn--outline"
                      href="https://www.instagram.com/kouponly/"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => track('instagram_main_click')}
                    >
                      Follow @kouponly
                    </a>
                    <a className="kp-btn kp-btn--outline" href="/community#events">
                      See past events
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              upcoming.map((event) => (
                <article className="kp-upcoming-event" key={event.id}>
                  <div className="kp-event-card">
                    <img
                      src={event.image}
                      alt={event.imageAlt}
                      width="1280"
                      height="720"
                      loading="lazy"
                    />
                    <div className="kp-event-info">
                      <p className="kp-event-date">
                        <time dateTime={event.startsAt}>{eventDate(event)}</time>
                      </p>
                      <h2>{event.title}</h2>
                      <p className="kp-event-venue">
                        {event.venue}, {event.city}
                      </p>
                      <p>{event.description}</p>
                      {isRegistrationOpen(event, now) ? (
                        <button
                          type="button"
                          className="kp-btn kp-btn--primary"
                          aria-expanded={selected === event.id}
                          aria-controls={`rsvp-${event.id}`}
                          onClick={() =>
                            setSelected(selected === event.id ? null : event.id)
                          }
                        >
                          {selected === event.id ? 'Close RSVP' : 'RSVP now'}
                        </button>
                      ) : (
                        <p>Registration closed</p>
                      )}
                    </div>
                  </div>
                  <div id={`rsvp-${event.id}`} hidden={selected !== event.id}>
                    {selected === event.id && (
                      <div className="kp-rsvp-panel">
                        <div>
                          <h3 ref={rsvpHeading} tabIndex={-1}>
                            Reserve your spot.
                          </h3>
                          <p>
                            Enter your details. We’ll email your confirmation, which
                            you’ll need to show at the event.
                          </p>
                        </div>
                        <RSVPForm event={event} />
                      </div>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </main>
    </PublicPage>
  )
}
