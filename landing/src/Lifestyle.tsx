import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { navigation } from './lifestyle-shell'
import { whatsappCommunity } from './community-link'
import './experience-world.css'
import { founders } from './content'
import {
  contactEmail,
  emailContent,
  parseEnquiry,
  track,
  type ConversionEvent,
} from './lib/enquiry'
import './lifestyle.css'
import '@fontsource/passion-one/latin-700.css'
import './peekabox-layout.css'
import './desktop-premium.css'
import './homepage-motion.css'
import './desktop-buttons.css'
import './site-refinements.css'
import './mobile-polish.css'
import './conversion-polish.css'
import './investor-page.css'
import './mobile-navigation-polish.css'
import './seo-guides.css'
import { getGuide, guidePaths, isGuidePath, type GuidePath } from './seo-guides'
import { SocialIcons } from './SocialIcons'
import { ReferenceHome } from './ReferenceHome'
import { faqs } from './home-faq'

const events = [
  {
    name: 'app',
    alt: 'Students showing the Kouponly app on their phones at the first community event',
    caption: 'Our first community event in Kochi.',
  },
  {
    name: 'friends',
    alt: 'Students meeting and spending time together at ViiBee The Cafe',
    caption: 'Students meeting at ViiBee The Cafe.',
  },
  {
    name: 'red-bull',
    alt: 'Red Bull being handed to an attendee at the Kouponly community event',
    caption: 'Red Bull at our event.',
  },
  {
    name: 'crowd',
    alt: 'The student community gathered around a table showing the Kouponly app',
    caption: 'Trying the Kouponly app together.',
  },
]
function Link({
  href,
  children,
  variant = 'primary',
  event,
  className = '',
}: {
  href: string
  children: ReactNode
  variant?: 'primary' | 'outline' | 'text' | 'green'
  event?: ConversionEvent
  className?: string
}) {
  const external = href.startsWith('https:')
  return (
    <a
      className={`kp-btn kp-btn--${variant} ${className}`}
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      onClick={event ? () => track(event) : undefined}
    >
      {children}
    </a>
  )
}
function Download({
  variant = 'primary',
  children = 'Get the app',
}: {
  variant?: 'primary' | 'outline' | 'text' | 'green'
  children?: ReactNode
}) {
  return (
    <Link href="/download" variant={variant} event="download_click">
      {children}
    </Link>
  )
}
export function SiteHeader({ path }: { path: string }) {
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let previous = window.scrollY
    let frame = 0
    const update = () => {
      frame = 0
      const y = Math.max(0, window.scrollY)
      if (window.innerWidth > 1100) {
        if (y < 90) setHidden(false)
        else if (Math.abs(y - previous) > 5) setHidden(y > previous)
      } else setHidden(false)
      if (Math.abs(y - previous) > 5 || y < 90) previous = y
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const escape = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        document.querySelector('.kp-menu[aria-expanded="true"]')
      ) {
        setOpen(false)
        document.querySelector<HTMLButtonElement>('.kp-menu')?.focus()
      }
    }
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('keydown', escape)
    const resize = () => {
      if (window.innerWidth > 1100) setOpen(false)
      update()
    }
    window.addEventListener('resize', resize)
    update()
    return () => {
      window.removeEventListener('scroll', schedule)
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', escape)
      window.removeEventListener('resize', resize)
    }
  }, [path])
  return (
    <header className={`kp-header pb-header ${hidden ? ' pb-header--hidden' : ''}`}>
      <div className="kp-header-inner">
        <a href="/" className="kp-logo" aria-label="Kouponly home">
          <img src="/kouponly-wordmark.webp" width="600" height="142" alt="Kouponly" />
        </a>
        <button
          type="button"
          className="kp-menu"
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'Menu'}
          aria-controls="kp-nav"
          onClick={() => setOpen(!open)}
        >
          <span className="pb-menu-icon" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
        <nav
          id="kp-nav"
          aria-label="Main navigation"
          className={open ? 'kp-nav kp-nav--open' : 'kp-nav'}
        >
          {navigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={path === item.href ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <a
            className="kp-mobile-ambassador-link"
            href="/careers#ambassador-apply"
            onClick={() => {
              setOpen(false)
              track('ambassador_apply_click')
            }}
          >
            Apply as a campus ambassador
          </a>
          <div className="pb-mobile-actions">
            <a
              className="pb-nav-cta pb-nav-partner"
              href="/brands"
              onClick={() => track('vendor_apply_click')}
            >
              Partner with us
            </a>
            <a
              className="pb-nav-cta pb-nav-app"
              href="/events"
              onClick={() => setOpen(false)}
            >
              Explore events
            </a>
          </div>
        </nav>
        <div className="pb-header-actions">
          <a
            className="pb-nav-cta pb-nav-partner"
            href="/brands"
            onClick={() => track('vendor_apply_click')}
          >
            Partner with us
          </a>
          <a
            className="pb-nav-cta pb-nav-app"
            href="/events"
            onClick={() => setOpen(false)}
          >
            Explore events
          </a>
        </div>
      </div>
    </header>
  )
}
function SocialLinks() {
  return <SocialIcons />
}
export function SiteFooter() {
  const footerRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const footer = footerRef.current
    if (!footer?.closest('.kp-home-shell') || typeof ResizeObserver === 'undefined')
      return
    const update = () => {
      // Only reveal a footer that fits in the viewport. Long FAQs and short
      // screens always use normal flow, so none of the links get clipped.
      footer.classList.toggle(
        'kp-footer--reveal',
        window.innerWidth > 900 && footer.offsetHeight < window.innerHeight - 96,
      )
    }
    const observer = new ResizeObserver(update)
    observer.observe(footer)
    window.addEventListener('resize', update)
    update()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])
  return (
    <footer className="kp-footer" ref={footerRef}>
      <div className="kp-container">
        <div className="kp-footer-main">
          <div className="kp-footer-brand">
            <a href="/" className="kp-logo" aria-label="Kouponly home">
              <img
                src="/kouponly-wordmark.webp"
                alt="Kouponly"
                width="600"
                height="142"
              />
            </a>
            <p>Built for students in India.</p>
          </div>
          <div className="kp-footer-links">
            <strong>Explore</strong>
            {navigation
              .filter(({ href }) => href !== '/community')
              .map(({ label, href }) => (
                <a href={href} key={href}>
                  {label}
                </a>
              ))}
            <a href="/student-discounts">Student discounts</a>
            <a href="/student-marketing">Student marketing</a>
            <a href="/download" onClick={() => track('download_click')}>
              Get the app
            </a>
          </div>
          <div className="kp-footer-links">
            <strong>Navigation</strong>
            <a href="/founders">Founders</a>
            <a href="/investment">Investors</a>
            <a href="/careers">Careers</a>
            <a href="/community">Community</a>
            <a href="/contact" onClick={() => track('contact_click')}>
              Contact us
            </a>
            <a href="/brands" onClick={() => track('vendor_apply_click')}>
              Partner with us
            </a>
          </div>
          <div className="kp-footer-links kp-footer-connect">
            <strong>Connect</strong>
            <a href={`mailto:${contactEmail}`} onClick={() => track('email_click')}>
              {contactEmail}
            </a>
            <SocialIcons />
          </div>
        </div>
        <details id="footer-faq" className="pb-footer-faq">
          <summary>Frequently asked questions</summary>
          <div>
            {faqs.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </details>
        <div className="kp-footer-bottom">
          <span>© 2026 Kouponly</span>
          <div>
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a href="/support">Support</a>
            <a href="/delete-account">Delete account</a>
          </div>
        </div>
      </div>
    </footer>
  )
}
export function PublicPage({ path, children }: { path: string; children: ReactNode }) {
  return (
    <div className={path === '/' ? 'kp kp-home-shell' : 'kp'}>
      <a className="kp-skip" href="#main-content">
        Skip to content
      </a>
      <SiteHeader path={path} />
      <div id="main-content" tabIndex={-1}>
        {children}
      </div>
      <SiteFooter />
    </div>
  )
}
function Shell({ path, children }: { path: string; children: ReactNode }) {
  return (
    <PublicPage path={path}>
      <main>{children}</main>
    </PublicPage>
  )
}
function Section({
  id,
  children,
  className = '',
}: {
  id?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section id={id} className={`kp-section ${className}`}>
      <div className="kp-container">{children}</div>
    </section>
  )
}
function EventPhoto({
  index,
  caption = false,
  eager = false,
  className = '',
}: {
  className?: string
  index: number
  caption?: boolean
  eager?: boolean
}) {
  const event = events[index]
  return (
    <figure className={`kp-event-photo ${className}`}>
      <img
        src={`/lifestyle/community/${event.name}-1280.webp`}
        srcSet={`/lifestyle/community/${event.name}-640.webp 640w, /lifestyle/community/${event.name}-1280.webp 1280w`}
        sizes="(max-width: 720px) 94vw, 55vw"
        alt={event.alt}
        width="1280"
        height="720"
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
      {caption && <figcaption>{event.caption}</figcaption>}
    </figure>
  )
}
function FAQ({ items }: { items: [string, string][] }) {
  return (
    <Section className="kp-faq">
      <h2>Frequently asked questions</h2>
      <div>
        {items.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </Section>
  )
}
export function StudentHome() {
  return (
    <Shell path="/">
      <ReferenceHome />
    </Shell>
  )
}
export function StudentsPage() {
  return (
    <Shell path="/students">
      <div className="kw-page">
        <section className="kw-page-hero">
          <div>
            <p className="kw-kicker">For students</p>
            <h1>Make college life yours.</h1>
            <p>
              Find people to meet, skills to learn and opportunities to create. Start with
              the part of student life you want to explore.
            </p>
            <div className="kw-actions">
              <a className="kw-button kw-button-lime" href="/events">
                Explore events
              </a>
              <a className="kw-text-link" href="/community">
                Meet the community
              </a>
            </div>
          </div>
          <img
            src="/lifestyle/community/app-1280.webp"
            alt="Students sharing the Kouponly app at the Kochi meetup"
            width="1280"
            height="720"
          />
        </section>
        <section className="kw-section">
          <div className="kw-section-heading">
            <div>
              <p className="kw-kicker">Your opportunities</p>
              <h2>Choose your next step.</h2>
            </div>
          </div>
          <div className="kw-info-grid">
            <article id="grow">
              <h3>Events & meetups</h3>
              <p>See published gatherings and find out how to participate.</p>
              <a className="kw-text-link" href="/events">
                Explore events
              </a>
            </article>
            <article>
              <h3>Workshops & skills</h3>
              <p>
                Explore ways to learn with other students and hear about upcoming
                activities.
              </p>
              <a className="kw-text-link" href="/workshops">
                Explore workshops
              </a>
            </article>
            <article id="earn">
              <h3>Creator opportunities</h3>
              <p>Share your interest in making content with brands.</p>
              <a className="kw-text-link" href="/ugc-marketing#creators">
                Become a creator
              </a>
            </article>
          </div>
        </section>
        <section className="kw-community">
          <div className="kw-community-photo">
            <img
              src="/lifestyle/community/friends-1280.webp"
              alt="Students at the first Kochi community meetup"
              width="1280"
              height="720"
              loading="lazy"
            />
          </div>
          <div className="kw-community-copy">
            <p className="kw-kicker">Campus leadership</p>
            <h2>Bring people together.</h2>
            <p>
              As a campus ambassador, help organise activities, share feedback and connect
              your college with Kouponly.
            </p>
            <div className="kw-actions">
              <a
                className="kw-button kw-button-dark"
                href="/careers#ambassador-apply"
                onClick={() => track('ambassador_apply_click')}
              >
                Apply to be an ambassador
              </a>
            </div>
          </div>
        </section>
        <section className="kw-section" id="deals">
          <h2>Explore local offers.</h2>
          <p>
            Browse participating places and check offer eligibility in the Kouponly app.
          </p>
          <a
            className="kw-button kw-button-dark"
            href="/download"
            onClick={() => track('download_click')}
          >
            Get the app
          </a>
        </section>
        <GuideLinks
          heading="Student resources"
          paths={guidePaths.filter((path) => getGuide(path).audience === 'student')}
        />
      </div>
    </Shell>
  )
}
export function CommunityPage() {
  return (
    <Shell path="/community">
      <div className="kw-page">
        <section className="kw-page-hero">
          <div>
            <p className="kw-kicker">The Kouponly community</p>
            <h1>Find your people.</h1>
            <p>
              Meet students who want to share experiences, exchange ideas and make more of
              campus life.
            </p>
            <div className="kw-actions">
              <a
                className="kw-button kw-button-lime"
                href={whatsappCommunity}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('whatsapp_click')}
              >
                Join WhatsApp
              </a>
              <a className="kw-text-link" href="/events">
                Explore events
              </a>
            </div>
          </div>
          <img
            src="/lifestyle/community/friends-1280.webp"
            alt="Students at the first Kouponly community meetup in Kochi"
            width="1280"
            height="720"
          />
        </section>
        <section id="events" className="kw-section">
          <p className="kw-kicker">10 December 2026 · Kochi</p>
          <h2>Our first community meetup.</h2>
          <p>
            Students came together at ViiBee The Cafe for a prototype launch, activities
            and conversations about student life.
          </p>
          <div className="kp-gallery">
            {events.slice(0, 3).map((e, i) => (
              <EventPhoto key={e.name} index={i} caption />
            ))}
          </div>
        </section>
        <section className="kw-community-next">
          <div>
            <h2>Bring Kouponly to your campus.</h2>
            <p>Help organise meetups and connect your campus with Kouponly.</p>
            <a
              className="kw-button kw-button-dark"
              href="/careers#ambassador-apply"
              onClick={() => track('ambassador_apply_click')}
            >
              Explore the ambassador programme
            </a>
          </div>
        </section>
      </div>
    </Shell>
  )
}
function EnquiryForm({
  kind,
  purpose,
}: {
  kind: 'vendor' | 'general' | 'ambassador'
  purpose?: 'creator'
}) {
  const vendor = kind === 'vendor'
  const ambassador = kind === 'ambassador'
  const application = vendor || ambassador
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [token, setToken] = useState('')
  const [captchaError, setCaptchaError] = useState(false)
  const captcha = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const submitting = useRef(false)
  const local = import.meta.env.DEV
  useEffect(() => {
    if (local) return
    let disposed = false
    const render = () => {
      if (!disposed && captcha.current && window.turnstile && widget.current === null)
        widget.current = window.turnstile.render(captcha.current, {
          sitekey: '0x4AAAAAAFSnYhXbadK8llya',
          callback: (value: string) => {
            setToken(value)
            setCaptchaError(false)
          },
          'expired-callback': () => setToken(''),
          'error-callback': () => {
            setToken('')
            setCaptchaError(true)
          },
        })
    }
    let attachedScript: HTMLScriptElement | null = null
    const onScriptError = () => {
      if (!disposed) setCaptchaError(true)
    }
    if (window.turnstile) render()
    else {
      let script = document.querySelector<HTMLScriptElement>(
        'script[src*="challenges.cloudflare.com/turnstile"]',
      )
      if (!script) {
        script = document.createElement('script')
        script.src =
          'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.async = true
        document.head.append(script)
      }
      attachedScript = script
      script.addEventListener('load', render)
      script.addEventListener('error', onScriptError)
    }
    return () => {
      disposed = true
      attachedScript?.removeEventListener('load', render)
      attachedScript?.removeEventListener('error', onScriptError)
      if (widget.current !== null) {
        window.turnstile?.remove(widget.current)
        widget.current = null
      }
    }
  }, [local])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting.current || status === 'sending' || (!local && !token)) return
    submitting.current = true
    const form = e.currentTarget
    setStatus('sending')
    setMessage('')
    try {
      const data = Object.fromEntries(new FormData(form))
      const response = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, kind, token }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'Could not submit. Please try again.')
      setStatus('success')
      setMessage(
        result.preview
          ? 'Local test received. No email was sent.'
          : application
            ? 'Thank you. Your application has been sent to our team.'
            : 'Thank you. Your message has been sent to our team.',
      )
      form.reset()
      if (widget.current !== null) window.turnstile?.reset(widget.current)
      setToken('')
    } catch (error) {
      setStatus('error')
      setMessage(
        error instanceof Error ? error.message : 'Could not submit. Please try again.',
      )
      if (widget.current !== null) window.turnstile?.reset(widget.current)
      setToken('')
    } finally {
      submitting.current = false
    }
  }
  function composeEmail() {
    const form = formRef.current
    if (!form || !form.reportValidity()) return
    const data = parseEnquiry({ ...Object.fromEntries(new FormData(form)), kind })
    if (!data) return
    const { subject, text } = emailContent(data)
    track('email_click')
    window.location.href = `mailto:${contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`
    setStatus('idle')
    setMessage(
      'Send the draft from your email app to complete your enquiry. Nothing is sent automatically.',
    )
  }
  const input = (
    label: string,
    name: string,
    type = 'text',
    required = true,
    maxLength = 160,
  ) => (
    <label className={vendor && name === 'city' ? 'kp-field-wide' : undefined}>
      {label}
      {!required && <span> (optional)</span>}
      <input
        name={name}
        type={type}
        required={required}
        maxLength={maxLength}
        inputMode={type === 'tel' ? 'tel' : undefined}
        onChange={
          type === 'tel'
            ? (e) => {
                const value = e.currentTarget.value
                const digits = value.replace(/\D/g, '').length
                e.currentTarget.setCustomValidity(
                  value && (!/^\+?[0-9 ()-]+$/.test(value) || digits < 7 || digits > 15)
                    ? 'Enter a valid phone number with 7 to 15 digits.'
                    : '',
                )
              }
            : undefined
        }
        autoComplete={
          name === 'name'
            ? 'name'
            : name === 'email'
              ? 'email'
              : name === 'phone'
                ? 'tel'
                : name === 'business'
                  ? 'organization'
                  : name === 'city'
                    ? 'address-level2'
                    : 'off'
        }
      />
    </label>
  )
  return (
    <form ref={formRef} className="kp-form" onSubmit={submit}>
      <div className="kp-form-grid">
        {input('Your name', 'name', 'text', true, 100)}
        {input('Email address', 'email', 'email', true, 254)}
        {vendor && (
          <>
            {input('Business name', 'business')}
            {input('Phone number', 'phone', 'tel', true, 40)}
            {input('City', 'city', 'text', true, 120)}
            <label className="kp-field-wide">
              Partnership interest
              <select
                name="category"
                defaultValue={
                  typeof window === 'undefined'
                    ? ''
                    : new URLSearchParams(window.location.search).get('interest') || ''
                }
              >
                <option value="">Select an interest</option>
                <option value="venue-events">Host a student event</option>
                <option value="creator-campaign">Student UGC campaign</option>
                <option value="brand-distribution">Brand distribution</option>
                <option value="student-offers">Student offers</option>
                <option value="other">Other partnership</option>
              </select>
            </label>
            <label className="kp-field-wide">
              Tell us about your goals (optional)
              <textarea name="message" rows={4} maxLength={2000} />
            </label>
          </>
        )}
        {ambassador && (
          <>
            {input('College or university', 'campus')}
            {input('City', 'city', 'text', true, 120)}
          </>
        )}
        {!vendor && (
          <label className="kp-field-wide">
            {vendor
              ? 'Tell us about your business and proposed offers'
              : ambassador
                ? 'Why would you like to become a Campus Ambassador?'
                : purpose === 'creator'
                  ? 'Tell us about your content, city and portfolio links'
                  : 'How can we help?'}
            <textarea name="message" rows={5} required={!vendor} maxLength={2000} />
          </label>
        )}
      </div>
      {purpose === 'creator' && (
        <input type="hidden" name="category" value="student-creator" />
      )}
      <div className="kp-honeypot" aria-hidden="true">
        <label>
          Leave this blank
          <input name="honeypot" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p className="kp-note">
        We use these details to respond to your enquiry. Read our{' '}
        <a href="/privacy">privacy policy</a>.
      </p>
      {!local && <div ref={captcha} />}
      {captchaError && (
        <p role="alert">
          Verification could not load. Try reloading or email us directly.
        </p>
      )}
      <button
        className="kp-btn kp-btn--primary"
        disabled={status === 'sending' || (!local && !token)}
        type="submit"
      >
        {status === 'sending'
          ? 'Sending…'
          : application
            ? 'Submit application'
            : 'Send enquiry'}
      </button>
      {(status === 'error' || captchaError) && (
        <button
          type="button"
          className="kp-btn kp-btn--outline kp-email-alternative"
          onClick={composeEmail}
        >
          Open in email app
        </button>
      )}
      {message && (
        <p
          role={status === 'error' ? 'alert' : 'status'}
          className={
            status === 'error'
              ? 'kp-form-error'
              : status === 'success'
                ? 'kp-form-success'
                : 'kp-note'
          }
        >
          {message}
        </p>
      )}
    </form>
  )
}
export function BusinessPage() {
  const partnerships = [
    [
      'Host an event',
      'Bring students to your venue for a shared activity or gathering.',
      'venue-events',
    ],
    [
      'Run a creator campaign',
      'Discuss a brief for student-created content featuring your product.',
      'creator-campaign',
    ],
    [
      'Reach the student community',
      'Plan how to introduce your brand through relevant Kouponly channels.',
      'brand-distribution',
    ],
  ] as const
  return (
    <Shell path="/brands">
      <div className="kw-page">
        <section className="kw-page-hero">
          <div>
            <p className="kw-kicker">For brands & venues</p>
            <h1>Bring your brand into student life.</h1>
            <p>
              Connect with students through hosted experiences, creator content and
              community partnerships.
            </p>
            <div className="kw-actions">
              <a className="kw-button kw-button-lime" href="#partnerships">
                Explore partnerships
              </a>
              <a className="kw-text-link" href="#apply">
                Send an enquiry
              </a>
            </div>
          </div>
          <img
            src="/lifestyle/partner-hero.webp"
            alt="Illustrative scene of a brand partnership"
            width="740"
            height="490"
          />
        </section>
        <section className="kw-section" id="partnerships">
          <p className="kw-kicker">Partnership options</p>
          <h2>Choose your objective.</h2>
          <div className="kw-info-grid">
            {partnerships.map(([title, description, interest]) => (
              <article key={interest}>
                <img
                  src={
                    interest === 'venue-events'
                      ? '/lifestyle/format-campus.webp'
                      : interest === 'creator-campaign'
                        ? '/lifestyle/format-video.webp'
                        : '/lifestyle/format-product.webp'
                  }
                  alt=""
                  loading="lazy"
                  width="480"
                  height="320"
                />
                <h3>{title}</h3>
                <p>{description}</p>
                <a
                  className="kw-text-link"
                  href={'/brands?interest=' + interest + '#apply'}
                >
                  Enquire about this
                </a>
              </article>
            ))}
          </div>
        </section>
        <section className="kw-partnership-process">
          <p className="kw-kicker">Working together</p>
          <h2>From brief to experience.</h2>
          <ol>
            <li>
              <strong>Share your goal</strong>
              <span>
                Tell us about your audience, location and what you want to achieve.
              </span>
            </li>
            <li>
              <strong>Plan the collaboration</strong>
              <span>
                Discuss the activity, creators, deliverables and distribution channels.
              </span>
            </li>
            <li>
              <strong>Agree on next steps</strong>
              <span>Confirm timing, responsibilities and usage terms with the team.</span>
            </li>
          </ol>
        </section>
        <section className="kw-section" id="apply">
          <div className="kw-form-panel">
            <h2>Tell us about your brand.</h2>
            <p>
              Share your goals and city. Our team can discuss the scope, availability and
              next steps with you.
            </p>
            <EnquiryForm kind="vendor" />
          </div>
        </section>
        <GuideLinks
          heading="Resources for brands"
          paths={guidePaths.filter((path) => getGuide(path).audience === 'business')}
        />
      </div>
    </Shell>
  )
}

export function WorkshopsPage() {
  return (
    <Shell path="/workshops">
      <div className="kw-page">
        <section className="kw-page-hero">
          <div>
            <p className="kw-kicker">Workshops & skills</p>
            <h1>Learn by doing.</h1>
            <p>
              Discover the idea behind Kouponly workshops and connect with students
              interested in learning together.
            </p>
            <div className="kw-actions">
              <a className="kw-button kw-button-lime" href="/events">
                See published events
              </a>
            </div>
          </div>
          <img
            src="/lifestyle/workshop.webp"
            alt="Illustration of students learning printmaking together"
            width="740"
            height="490"
          />
        </section>
        <section className="kw-section">
          <h2>Stay in the loop.</h2>
          <p>
            Workshop dates are announced with event details when confirmed. Join the
            community for updates or help organise an activity on your campus.
          </p>
          <div className="kw-actions">
            <a
              className="kw-button kw-button-dark"
              href={whatsappCommunity}
              target="_blank"
              rel="noopener noreferrer"
            >
              Join WhatsApp
            </a>
            <a className="kw-text-link" href="/careers#ambassador-apply">
              Become an ambassador
            </a>
          </div>
        </section>
      </div>
    </Shell>
  )
}

export function CreatorPage() {
  return (
    <Shell path="/ugc-marketing">
      <div className="kw-page">
        <section className="kw-page-hero">
          <div>
            <p className="kw-kicker">Student creators & brands</p>
            <h1>Create with Kouponly.</h1>
            <p>
              Explore student-created content for brands and opportunities for students to
              bring their creative skills to a brief.
            </p>
            <div className="kw-actions">
              <a className="kw-button kw-button-lime" href="#creators">
                For creators
              </a>
              <a className="kw-text-link" href="/brands?interest=creator-campaign#apply">
                For brands
              </a>
            </div>
          </div>
          <img
            src="/lifestyle/day-create.webp"
            alt="Illustration of a student filming content"
            width="740"
            height="490"
          />
        </section>
        <section className="kw-section" id="creators">
          <div className="kw-form-panel">
            <h2>Join the creator conversation.</h2>
            <p>
              Tell us what you create, your city and any portfolio links. The team can
              follow up when a suitable brief is available.
            </p>
            <EnquiryForm kind="general" purpose="creator" />
          </div>
        </section>
        <section className="kw-section">
          <h2>For brand teams.</h2>
          <p>
            Share your product, audience, deliverables and intended usage. We can discuss
            creator selection, review and distribution terms.
          </p>
          <a
            className="kw-button kw-button-dark"
            href="/brands?interest=creator-campaign#apply"
          >
            Enquire about a campaign
          </a>
        </section>
      </div>
    </Shell>
  )
}
export function AboutPage() {
  return (
    <Shell path="/founders">
      <Section className="kp-page-hero pb-inner-hero">
        <h1>
          Meet the <span>founders.</span>
        </h1>
        <p className="kp-lead">
          Kouponly was founded by Neil Jose Pillard and Aazam Thakur.
        </p>
      </Section>
      <Section>
        <div className="kp-founders">
          {founders.map((f) => (
            <article key={f.id}>
              <img
                src={`/lifestyle/founders/${f.id}.webp`}
                alt={f.fullName}
                width="640"
                height="640"
                loading="lazy"
              />
              <div>
                <p className="kp-eyebrow">
                  {f.id === 'neil' ? 'Founder & CEO' : 'Co-founder & CTO'}
                </p>
                <h2>{f.fullName}</h2>
                <p>
                  {f.id === 'neil'
                    ? 'Leads business development, operations and growth. Experienced in building student communities and commercial partnerships.'
                    : 'Leads product, engineering and technology. Experienced in data, AI and building scalable platforms.'}
                </p>
                <Link href={f.linkedin} variant="outline" className="kp-linkedin">
                  LinkedIn
                </Link>
              </div>
            </article>
          ))}
        </div>
      </Section>
    </Shell>
  )
}
export function CareersPage() {
  useEffect(() => {
    // On client-rendered navigation, the browser may try to resolve the fragment
    // before React has mounted the form. Scroll after it is in the document.
    let frame = 0
    let nextFrame = 0
    const scrollToApplication = () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(nextFrame)
      if (window.location.hash !== '#ambassador-apply') return
      frame = requestAnimationFrame(() => {
        nextFrame = requestAnimationFrame(() => {
          const section = document.getElementById('ambassador-apply')
          if (!section) return
          document.getElementById('ambassador-form-title')?.focus({ preventScroll: true })
          section.scrollIntoView?.({ block: 'start', behavior: 'instant' })
        })
      })
    }
    scrollToApplication()
    window.addEventListener('hashchange', scrollToApplication)
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(nextFrame)
      window.removeEventListener('hashchange', scrollToApplication)
    }
  }, [])
  return (
    <Shell path="/careers">
      <Section className="kp-page-hero kp-careers-hero">
        <h1>
          Be a student <span>ambassador.</span>
        </h1>
        <p className="kp-lead">
          Bring Kouponly to your campus and help shape a better student experience.
        </p>
        <Link href="#ambassador-apply" event="ambassador_apply_click">
          Become a Campus Ambassador
        </Link>
      </Section>
      <Section className="kp-ambassador-details">
        <div className="kp-careers-intro">
          <div>
            <h2>Be the connection between Kouponly and your campus.</h2>
            <p>
              Our ambassadors help students discover Kouponly, listen to what their campus
              needs and work with our team on community activities. It’s an opportunity to
              learn by doing alongside your studies.
            </p>
          </div>
          <EventPhoto index={1} />
        </div>
        <h2>What you’ll do.</h2>
        <div className="kp-steps kp-business-benefits">
          <article>
            <h3>Student outreach</h3>
            <p>
              Introduce Kouponly to fellow students and help them understand how to use
              the app.
            </p>
          </article>
          <article>
            <h3>Campus activities</h3>
            <p>
              Help organise meetups and community initiatives, and share ideas for new
              events.
            </p>
          </article>
          <article>
            <h3>Feedback and growth</h3>
            <p>
              Share student feedback and ideas with our team while building leadership and
              communication skills.
            </p>
          </article>
        </div>
      </Section>
      <Section id="ambassador-apply" className="kp-soft">
        <div className="kp-form-layout">
          <div>
            <h2 id="ambassador-form-title" tabIndex={-1}>
              Apply to be a Campus Ambassador.
            </h2>
            <p>
              Tell us about your campus and why you want to join. Our team will review
              your application and get in touch.
            </p>
            <p>
              Questions? <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
            </p>
          </div>
          <EnquiryForm kind="ambassador" />
        </div>
      </Section>
      <Section className="kp-career-email">
        <h2>Want to join the Kouponly team?</h2>
        <p>
          Email us with a short introduction, the role or area you’re interested in, why
          you want to work with Kouponly, and your CV or portfolio if available.
        </p>
        <a
          className="kp-btn kp-btn--outline"
          href={`mailto:${contactEmail}?subject=Careers%20at%20Kouponly&body=Name%3A%0AInterested%20role%3A%0AWhy%20Kouponly%3A%0ACV%20or%20portfolio%3A%0A`}
          onClick={() => track('email_click')}
        >
          Apply by email
        </a>
      </Section>
    </Shell>
  )
}
export function ContactPage() {
  return (
    <Shell path="/contact">
      <Section className="kp-page-hero kp-contact-hero">
        <h1>
          Contact <span>Kouponly.</span>
        </h1>
        <p className="kp-lead">
          Questions, feedback or collaboration ideas? Get in touch directly.
        </p>
        <a
          className="kp-btn kp-btn--primary"
          href={`mailto:${contactEmail}`}
          onClick={() => track('email_click')}
        >
          {contactEmail}
        </a>
      </Section>
      <Section className="kp-contact-options">
        <div className="kp-contact-grid">
          <article>
            <h2>For businesses</h2>
            <p>List your offers or discuss a partnership.</p>
            <Link href="/brands" variant="outline" event="vendor_apply_click">
              Partner with us
            </Link>
          </article>
          <article>
            <h2>App support</h2>
            <p>Need help with verification, your account or an offer?</p>
            <Link href="/support" variant="outline">
              Visit support
            </Link>
          </article>
        </div>
        <div className="kp-contact-grid kp-contact-office">
          <article>
            <h2>Our office</h2>
            <address>
              1st Floor, C&amp;A Building, Vallathol Junction, Edappally–Pukkattupady
              Road, Thrikkakara P.O., Kakkanad, Kochi, Kerala 682021, India.
            </address>
          </article>
        </div>
        <SocialLinks />
      </Section>
    </Shell>
  )
}
export function NotFound() {
  return (
    <Shell path="/404">
      <Section className="kp-page-hero">
        <h1>Page not found.</h1>
        <p>That page may have moved.</p>
        <Link href="/">Back to home</Link>
      </Section>
    </Shell>
  )
}

const investorMilestones = [
  { value: '1,100+', label: 'Pre-launch waitlist sign-ups' },
  { value: '50+', label: 'Business agreements signed' },
  { value: '100+', label: 'Early beta app users' },
  { value: '100+', label: 'Discounts secured' },
]

const investorFounderProfiles = [
  {
    id: 'neil',
    name: 'Neil Jose Pillard',
    role: 'Founder & CEO',
    focus: 'Growth & business development',
    description:
      'Helped take ClassMate from prototype to commercial launch in Qatar, with experience building student communities, brand partnerships and operating teams.',
  },
  {
    id: 'aazam',
    name: 'Aazam Thakur',
    role: 'Co-founder & CTO',
    focus: 'Product & engineering',
    description:
      'Full-stack product engineer with experience in open-source infrastructure, data engineering and applied AI research, including Google Summer of Code and Airbyte.',
  },
]

export function PublicInvestorPage() {
  const enquiryLink = `mailto:${contactEmail}?subject=Kouponly%20investor%20enquiry`
  return (
    <Shell path="/investment">
      <Section className="kp-page-hero kp-investor-hero">
        <div className="kp-investor-intro">
          <p className="kp-eyebrow">For investors</p>
          <h1>
            Building for India's <span>student economy.</span>
          </h1>
          <p className="kp-lead">
            Kouponly connects students with businesses through everyday savings,
            real-world experiences and opportunities. We're building a student-first
            platform in India.
          </p>
          <Link href={enquiryLink} event="email_click">
            Contact our team
          </Link>
        </div>
        <EventPhoto index={0} eager caption />
      </Section>

      <Section className="kp-investor-traction">
        <div className="kp-investor-section-heading">
          <h2>Early traction.</h2>
          <p>Launch milestones · September–December 2026</p>
        </div>
        <dl className="kp-investor-metrics">
          {investorMilestones.map(({ value, label }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="kp-investor-note">
          Historical company-reported milestones, not live or monthly active-user figures.
        </p>
      </Section>

      <Section className="kp-investor-market">
        <div className="kp-investor-market-copy">
          <h2>A student market with room to grow.</h2>
          <p>
            Student life is fragmented across places to shop, communities to join and
            opportunities to discover. We believe a dedicated platform can make it easier
            for students and businesses to connect.
          </p>
          <a
            className="kp-investor-source"
            href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=2282525&lang=2&reg=48"
            target="_blank"
            rel="noopener noreferrer"
          >
            Source: Ministry of Education, AISHE 2023–24
          </a>
        </div>
        <div className="kp-investor-market-number">
          <strong>45M</strong>
          <p>Students enrolled in higher education in India in 2023–24.</p>
        </div>
      </Section>

      <Section className="kp-investor-product">
        <h2>One platform, built around students.</h2>
        <div className="kp-investor-pillars">
          <article>
            <h3>Save</h3>
            <p className="kp-investor-stage">Available now</p>
            <p>
              Meaningful discounts from participating businesses, all in the Kouponly app.
            </p>
          </article>
          <article>
            <h3>Earn</h3>
            <p className="kp-investor-stage">In development</p>
            <p>Creative campaigns and paid opportunities for eligible students.</p>
          </article>
          <article>
            <h3>Grow</h3>
            <p className="kp-investor-stage">Community events and future opportunities</p>
            <p>
              Experiences, connections and opportunities that help students move forward.
            </p>
          </article>
        </div>
        <Link href="/students" variant="outline">
          Explore Kouponly
        </Link>
      </Section>

      <Section className="kp-investor-founders">
        <h2>Meet the founders.</h2>
        <div className="kp-investor-founder-grid">
          {investorFounderProfiles.map((founder) => (
            <article key={founder.id}>
              <img
                src={`/lifestyle/founders/${founder.id}.webp`}
                alt={founder.name}
                width="640"
                height="640"
                loading="lazy"
                decoding="async"
              />
              <div>
                <h3>{founder.name}</h3>
                <p className="kp-investor-role">{founder.role}</p>
                <p className="kp-investor-focus">{founder.focus}</p>
                <p>{founder.description}</p>
              </div>
            </article>
          ))}
        </div>
        <Link href="/founders" variant="outline">
          Meet our team
        </Link>
      </Section>

      <Section id="investor-contact" className="kp-investor-contact">
        <div>
          <h2>Let's talk.</h2>
          <p>
            For investor enquiries, company information or a conversation with our
            founders, email our team directly.
          </p>
          <Link href={enquiryLink} event="email_click">
            {contactEmail}
          </Link>
        </div>
        <div className="kp-investor-office">
          <h3>Our office</h3>
          <address>
            1st Floor, C&amp;A Building, Vallathol Junction, Edappally–Pukkattupady Road,
            Thrikkakara P.O., Kakkanad, Kochi, Kerala 682021, India.
          </address>
        </div>
      </Section>
    </Shell>
  )
}

function GuideLinks({
  heading,
  paths,
}: {
  heading: string
  paths: readonly GuidePath[]
}) {
  return (
    <Section className="kp-guide-related">
      <h2>{heading}</h2>
      <div className="kp-guide-links">
        {paths.map((path) => (
          <a key={path} href={path}>
            {getGuide(path).label}
          </a>
        ))}
      </div>
    </Section>
  )
}

export function SeoGuidePage({ path }: { path: GuidePath }) {
  const guide = getGuide(path)
  const business = guide.audience === 'business'
  const parent = business ? '/brands' : '/students'
  return (
    <Shell path={path}>
      <div className="kp-guide">
        <Section className="kp-guide-hero">
          <nav className="kp-guide-breadcrumb" aria-label="Breadcrumb">
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            <a href={parent}>{business ? 'For Businesses' : 'For Students'}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{guide.label}</span>
          </nav>
          <div
            className={
              guide.photo ? 'kp-guide-intro kp-guide-intro--photo' : 'kp-guide-intro'
            }
          >
            <div>
              <h1>{guide.heading}</h1>
              <p className="kp-lead">{guide.intro}</p>
              {business ? (
                <Link href="/brands#apply" event="vendor_apply_click">
                  Apply to become a vendor
                </Link>
              ) : (
                <Download>Find offers in the app</Download>
              )}
            </div>
            {guide.photo && (
              <figure>
                <img
                  src={`/lifestyle/community/${guide.photo.name}-1280.webp`}
                  srcSet={`/lifestyle/community/${guide.photo.name}-640.webp 640w, /lifestyle/community/${guide.photo.name}-1280.webp 1280w`}
                  sizes="(max-width: 760px) 92vw, 45vw"
                  width="1280"
                  height="720"
                  alt={guide.photo.alt}
                  decoding="async"
                />
                <figcaption>{guide.photo.caption}</figcaption>
              </figure>
            )}
          </div>
        </Section>
        <Section className="kp-guide-body">
          <div className="kp-guide-article">
            {guide.sections.map((section) => (
              <section key={section.heading}>
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.points && (
                  <ul>
                    {section.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
          <aside className="kp-guide-action">
            <h2>{business ? 'List your business.' : 'Find your next deal.'}</h2>
            <p>
              {business
                ? 'Share your business details with our team.'
                : 'See current offers, locations and conditions in Kouponly.'}
            </p>
            {business ? (
              <Link href="/brands#apply" event="vendor_apply_click">
                Become a vendor
              </Link>
            ) : (
              <Download />
            )}
            {business && <a href={`mailto:${contactEmail}`}>{contactEmail}</a>}
          </aside>
        </Section>
        <FAQ items={guide.questions.map(([q, a]) => [q, a])} />
        <GuideLinks
          heading="More from Kouponly"
          paths={guide.related.filter(isGuidePath)}
        />
      </div>
    </Shell>
  )
}
