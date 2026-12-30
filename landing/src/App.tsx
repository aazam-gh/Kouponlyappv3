import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  canonicalPage,
  lifestyleMetadata,
  noIndexPaths,
  socialMetadata,
} from './lifestyle-metadata'
import {
  BusinessPage,
  CreatorPage,
  WorkshopsPage,
  CommunityPage,
  CareersPage,
  StudentHome,
  StudentsPage,
  AboutPage,
  ContactPage,
  NotFound,
  PublicPage,
  PublicInvestorPage,
  SeoGuidePage,
} from './Lifestyle'
import { EventsPage } from './EventsPage'
import { isGuidePath } from './seo-guides'
const TURNSTILE_SITE_KEY = '0x4AAAAAAFSnYhXbadK8llya'
declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string
          callback: (token: string) => void
          'expired-callback': () => void
          'error-callback': (errorCode?: string) => void
        },
      ) => string
      remove: (widgetId: string) => void
      reset: (widgetId: string) => void
    }
  }
}

function Brand({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className={`brand${onDark ? '' : ' brand--dark'}`}>
      <img
        className="brand-logo-image"
        src={onDark ? '/kouponly-wordmark-light.webp' : '/kouponly-wordmark.webp'}
        alt="Kouponly"
      />
    </span>
  )
}

type WaitlistStatus = 'idle' | 'submitting' | 'success' | 'error'
type TurnstileStatus = 'loading' | 'ready' | 'error'
type AdminStatus = 'idle' | 'submitting' | 'error'

type WaitlistEntry = {
  id: number
  name: string
  email: string
  phone: string
  instagram_handle: string
  created_at: string
}

type Country = { name: string; code: string; dialCode: string }

const countries: Country[] = [
  { name: 'India', code: 'IN', dialCode: '+91' },
  { name: 'Qatar', code: 'QA', dialCode: '+974' },
  { name: 'United Arab Emirates', code: 'AE', dialCode: '+971' },
  { name: 'United States', code: 'US', dialCode: '+1' },
  { name: 'United Kingdom', code: 'GB', dialCode: '+44' },
  { name: 'Canada', code: 'CA', dialCode: '+1' },
  { name: 'Australia', code: 'AU', dialCode: '+61' },
  { name: 'Bangladesh', code: 'BD', dialCode: '+880' },
  { name: 'Bahrain', code: 'BH', dialCode: '+973' },
  { name: 'France', code: 'FR', dialCode: '+33' },
  { name: 'Germany', code: 'DE', dialCode: '+49' },
  { name: 'Indonesia', code: 'ID', dialCode: '+62' },
  { name: 'Ireland', code: 'IE', dialCode: '+353' },
  { name: 'Italy', code: 'IT', dialCode: '+39' },
  { name: 'Japan', code: 'JP', dialCode: '+81' },
  { name: 'Kenya', code: 'KE', dialCode: '+254' },
  { name: 'Kuwait', code: 'KW', dialCode: '+965' },
  { name: 'Malaysia', code: 'MY', dialCode: '+60' },
  { name: 'Maldives', code: 'MV', dialCode: '+960' },
  { name: 'Nepal', code: 'NP', dialCode: '+977' },
  { name: 'Netherlands', code: 'NL', dialCode: '+31' },
  { name: 'New Zealand', code: 'NZ', dialCode: '+64' },
  { name: 'Nigeria', code: 'NG', dialCode: '+234' },
  { name: 'Oman', code: 'OM', dialCode: '+968' },
  { name: 'Pakistan', code: 'PK', dialCode: '+92' },
  { name: 'Philippines', code: 'PH', dialCode: '+63' },
  { name: 'Saudi Arabia', code: 'SA', dialCode: '+966' },
  { name: 'Singapore', code: 'SG', dialCode: '+65' },
  { name: 'South Africa', code: 'ZA', dialCode: '+27' },
  { name: 'South Korea', code: 'KR', dialCode: '+82' },
  { name: 'Sri Lanka', code: 'LK', dialCode: '+94' },
  { name: 'Turkey', code: 'TR', dialCode: '+90' },
]

function WaitlistPage() {
  const [termsOpen, setTermsOpen] = useState(false)
  const termsToggleRef = useRef<HTMLButtonElement>(null)
  const [count, setCount] = useState<number | null>(null)
  const [status, setStatus] = useState<WaitlistStatus>('idle')
  const [message, setMessage] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileStatus, setTurnstileStatus] = useState<TurnstileStatus>('loading')
  const [selectedCountry, setSelectedCountry] = useState(countries[0])
  const [localPhone, setLocalPhone] = useState('')
  const turnstileContainerRef = useRef<HTMLDivElement>(null)
  const turnstileWidgetIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!termsOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTermsOpen(false)
        termsToggleRef.current?.focus()
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [termsOpen])

  useEffect(() => {
    let active = true

    const loadCount = async () => {
      try {
        const response = await fetch('/api/waitlist/count')
        if (!response.ok) throw new Error('Count request failed')
        const data = (await response.json()) as { count?: unknown }
        if (active && typeof data.count === 'number') setCount(data.count)
      } catch {
        // The signup form remains usable if the social-proof count is temporarily unavailable.
      }
    }

    void loadCount()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const container = turnstileContainerRef.current
    if (!container) return

    const widgetContainer = document.createElement('div')
    container.replaceChildren(widgetContainer)
    let widgetId: string | undefined
    const render = () => {
      if (!window.turnstile || widgetId) return
      widgetId = window.turnstile.render(widgetContainer, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => {
          setTurnstileToken(token)
          setTurnstileStatus('ready')
        },
        'expired-callback': () => {
          setTurnstileToken('')
          setTurnstileStatus('loading')
          if (widgetId) window.turnstile?.reset(widgetId)
        },
        'error-callback': () => {
          setTurnstileToken('')
          setTurnstileStatus('error')
        },
      })
      turnstileWidgetIdRef.current = widgetId
    }

    let script = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/"]',
    )
    const handleScriptError = () => setTurnstileStatus('error')
    if (window.turnstile) {
      render()
    } else if (script) {
      script.addEventListener('load', render)
      script.addEventListener('error', handleScriptError, { once: true })
    } else {
      script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.addEventListener('load', render)
      script.addEventListener('error', handleScriptError, { once: true })
      document.head.append(script)
    }

    return () => {
      if (widgetId) window.turnstile?.remove(widgetId)
      if (turnstileWidgetIdRef.current === widgetId) {
        turnstileWidgetIdRef.current = null
      }
      script?.removeEventListener('load', render)
      script?.removeEventListener('error', handleScriptError)
      widgetContainer.remove()
    }
  }, [])

  const retryVerification = () => {
    setTurnstileToken('')
    setTurnstileStatus('loading')
    if (turnstileWidgetIdRef.current && window.turnstile) {
      window.turnstile.reset(turnstileWidgetIdRef.current)
    } else {
      window.location.reload()
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formElement = event.currentTarget
    setStatus('submitting')
    setMessage('')

    if (!turnstileToken) {
      setStatus('error')
      setMessage('Verification is still loading. Please wait a moment and try again.')
      return
    }

    const form = new FormData(formElement)
    const payload = {
      name: String(form.get('name') ?? ''),
      email: String(form.get('email') ?? ''),
      phone: `${selectedCountry.dialCode} ${localPhone}`,
      instagramHandle: String(form.get('instagramHandle') ?? ''),
      website: String(form.get('website') ?? ''),
      turnstileToken,
    }

    try {
      const response = await fetch('/api/waitlist/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await response.json()) as { count?: unknown; message?: unknown }

      if (!response.ok) {
        setTurnstileToken('')
        setTurnstileStatus('loading')
        if (turnstileWidgetIdRef.current) {
          window.turnstile?.reset(turnstileWidgetIdRef.current)
        }
        setStatus('error')
        setMessage(
          data.message === 'Complete the verification before joining the waitlist.'
            ? 'Verification expired. It has been refreshed—please try again.'
            : typeof data.message === 'string'
              ? data.message
              : 'Unable to join the waitlist.',
        )
        return
      }

      if (typeof data.count === 'number') setCount(data.count)
      formElement.reset()
      setLocalPhone('')
      setSelectedCountry(countries[0])
      setTurnstileToken('')
      setTurnstileStatus('loading')
      if (turnstileWidgetIdRef.current) {
        window.turnstile?.reset(turnstileWidgetIdRef.current)
      }
      setStatus('success')
      setMessage('')
    } catch {
      setTurnstileToken('')
      setTurnstileStatus('loading')
      if (turnstileWidgetIdRef.current) {
        window.turnstile?.reset(turnstileWidgetIdRef.current)
      }
      setStatus('error')
      setMessage('We could not reach the waitlist right now. Please try again.')
    }
  }

  return (
    <PublicPage path="/waitlist">
      <div className="waitlist-page life-waitlist">
        <main className="waitlist-main">
          <section className="waitlist-intro" aria-labelledby="waitlist-title">
            <p className="kicker">Kouponly is coming</p>
            <h1 id="waitlist-title">Get early access to Kouponly.</h1>
            <p>
              Get student-only deals and opportunities when Kouponly launches in your
              city.
            </p>
            <div className="waitlist-count" aria-live="polite">
              {count !== null && (
                <>
                  <strong>{count.toLocaleString()}</strong>
                  <span>people have joined the waitlist</span>
                </>
              )}
            </div>
          </section>
          <section className="waitlist-card" aria-labelledby="waitlist-form-title">
            {status === 'success' ? (
              <div className="waitlist-confirmation" role="status">
                <h2 id="waitlist-form-title">Congratulations, you're in the waitlist.</h2>
              </div>
            ) : (
              <>
                <div className="waitlist-card__topline">
                  <span>Early access</span>
                </div>
                <h2 id="waitlist-form-title">Save your spot.</h2>
                <p>We’ll let you know when it launches near you.</p>
                <form
                  id="waitlist-form"
                  className="waitlist-form"
                  onSubmit={handleSubmit}
                >
                  <div className="waitlist-form__trap" aria-hidden="true">
                    <label htmlFor="website">Website</label>
                    <input
                      id="website"
                      name="website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                    />
                  </div>
                  <label>
                    Your name
                    <input
                      name="name"
                      type="text"
                      autoComplete="name"
                      minLength={2}
                      maxLength={100}
                      required
                    />
                  </label>
                  <label>
                    Email address
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                  </label>
                  <label className="waitlist-form__phone-label">
                    Mobile number
                    <span className="waitlist-form__phone-row">
                      <select
                        className="country-picker"
                        aria-label="Country code"
                        value={selectedCountry.code}
                        onChange={(event) => {
                          const country = countries.find(
                            (item) => item.code === event.target.value,
                          )
                          if (country) setSelectedCountry(country)
                        }}
                      >
                        {countries.map((country) => (
                          <option key={country.code} value={country.code}>
                            {country.name} ({country.dialCode})
                          </option>
                        ))}
                      </select>
                      <input
                        name="localPhone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        aria-label="Mobile number"
                        placeholder="98765 43210"
                        pattern="[0-9 \(\)\-]{6,15}"
                        value={localPhone}
                        onChange={(event) => setLocalPhone(event.target.value)}
                        required
                      />
                    </span>
                    <small>Choose a country code, then enter your number.</small>
                  </label>
                  <label>
                    Instagram handle <span className="optional-label">(optional)</span>
                    <input
                      name="instagramHandle"
                      type="text"
                      autoComplete="off"
                      placeholder="yourhandle"
                      maxLength={30}
                    />
                    <small>Leave blank if you prefer.</small>
                  </label>
                  <div className="waitlist-form__verification">
                    <div
                      className="waitlist-form__turnstile"
                      ref={turnstileContainerRef}
                    />
                    <p className="waitlist-form__verification-status" aria-live="polite">
                      {turnstileStatus === 'ready'
                        ? 'Verification complete.'
                        : turnstileStatus === 'error'
                          ? 'Verification could not load. Check your connection or privacy blocker.'
                          : 'Checking verification…'}
                    </p>
                    {turnstileStatus === 'error' ? (
                      <button
                        className="waitlist-form__verification-retry"
                        type="button"
                        onClick={retryVerification}
                      >
                        Retry verification
                      </button>
                    ) : null}
                  </div>
                  <button
                    className="waitlist-form__submit"
                    type="submit"
                    aria-busy={status === 'submitting'}
                    disabled={status === 'submitting' || turnstileStatus !== 'ready'}
                  >
                    {status === 'submitting'
                      ? 'Joining waitlist…'
                      : turnstileStatus === 'ready'
                        ? 'Join the waitlist'
                        : 'Waiting for verification…'}
                  </button>
                  <p className="waitlist-form__notice">
                    No spam. We’ll only contact you about Kouponly. Read our{' '}
                    <a href="/privacy">privacy policy</a>.
                  </p>
                  <p className="waitlist-form__instagram">
                    Follow{' '}
                    <a
                      href="https://www.instagram.com/kouponly/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      @kouponly
                    </a>{' '}
                    and{' '}
                    <a
                      href="https://www.instagram.com/kouponly.in/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      @kouponly.in
                    </a>{' '}
                    on Instagram.
                  </p>
                  {message ? (
                    <p
                      className={`waitlist-form__message waitlist-form__message--${status}`}
                      role={status === 'error' ? 'alert' : 'status'}
                    >
                      {message}
                    </p>
                  ) : null}
                </form>
              </>
            )}
          </section>
        </main>
        <div className="waitlist-terms">
          <button
            className="waitlist-terms__toggle"
            type="button"
            ref={termsToggleRef}
            aria-expanded={termsOpen}
            aria-controls="waitlist-terms-panel"
            onClick={() => setTermsOpen((open) => !open)}
          >
            Giveaway terms &amp; conditions
          </button>
          <section
            id="waitlist-terms-panel"
            className="waitlist-terms__panel"
            aria-labelledby="waitlist-terms-title"
            hidden={!termsOpen}
          >
            <div className="waitlist-terms__heading">
              <h2 id="waitlist-terms-title">
                Kouponly Giveaway – Terms &amp; Conditions
              </h2>
              <button
                type="button"
                aria-label="Close terms and conditions"
                onClick={() => {
                  setTermsOpen(false)
                  termsToggleRef.current?.focus()
                }}
              >
                ×
              </button>
            </div>
            <ol>
              <li>
                <strong>Giveaway Period:</strong> The giveaway is valid only for the first
                month from the official launch date of the Kouponly waitlist.
              </li>
              <li>
                <strong>Minimum Participation Requirement:</strong> The giveaway will only
                be conducted if the Kouponly waitlist reaches 15,000 registered users
                within the first month.
              </li>
              <li>
                <strong>Cancellation Condition:</strong> If the waitlist does not reach
                15,000 registered users by the end of the first month, the giveaway will
                be automatically cancelled and declared invalid.
              </li>
              <li>
                <strong>No Extension:</strong> Registrations received after the
                first-month deadline will not count towards the giveaway target. The
                giveaway will not be extended beyond the specified period.
              </li>
              <li>
                <strong>Prize Distribution:</strong> Prizes will only be awarded if the
                minimum participation requirement is met within the specified timeframe.
              </li>
            </ol>
          </section>
        </div>
      </div>
    </PublicPage>
  )
}

function PrivacyPage() {
  return (
    <PublicPage path="/privacy">
      <div className="privacy-page">
        <main className="privacy-main">
          <p className="kicker">Privacy policy</p>
          <h1>Your information, plainly explained.</h1>
          <p className="privacy-lede">Updated 3 December 2026</p>
          <div className="privacy-content">
            <section>
              <h2>What we collect</h2>
              <p>
                When you join the waitlist, we collect your name, email address, mobile
                number, and optional Instagram handle. Our signup form also uses
                Cloudflare Turnstile to help prevent spam and abuse.
              </p>
            </section>
            <section>
              <h2>Website enquiries and analytics</h2>
              <p>
                When you submit an enquiry or vendor application, we process the details
                you provide to respond to your request by email. We use a transactional
                email provider and Cloudflare Turnstile to deliver messages and prevent
                abuse. We also count anonymous conversion events such as app download link
                clicks, social link clicks and successful form submissions; these counters
                may include the public page where the action happened, but do not contain
                your name, email address or tracking cookies.
              </p>
            </section>
            <section>
              <h2>Event registrations</h2>
              <p>
                When you RSVP for a Kouponly event, we collect your full name, email
                address, phone number and college or university. We use these details to
                confirm your registration by email and manage event attendance and
                check-in. Authorised team members can access the registration roster. We
                keep registration data while needed to administer the event and handle
                related enquiries. You can request deletion or correction by contacting
                info@kouponly.in.
              </p>
            </section>
            <section>
              <h2>How we use it</h2>
              <p>
                We use these details to manage the waitlist, contact you about Kouponly
                launch updates, and protect the form from fraudulent signups. We do not
                sell your personal information.
              </p>
            </section>
            <section>
              <h2>Who can access it</h2>
              <p>
                Kouponly’s authorised team can access waitlist records when needed to run
                the launch. We use Cloudflare to host this site, verify signups, and store
                the waitlist. We share information only with service providers needed for
                those purposes or when required by law.
              </p>
            </section>
            <section>
              <h2>Retention and your choices</h2>
              <p>
                We keep your waitlist details while they are needed for the launch and its
                follow-up communications. You can ask to access, correct, or delete your
                details, or stop receiving updates, by emailing{' '}
                <a href="mailto:info@kouponly.in">info@kouponly.in</a>.
              </p>
            </section>
            <section>
              <h2>Kouponly mobile app</h2>
              <p>
                Kouponly Private Limited processes account details such as your name,
                email, phone number, date of birth, city, and profile photo, where
                provided. We also process saved vendors and offers, referrals,
                redemptions, and support messages. Student verification uses the school
                email, any student ID image you choose to submit, and the review outcome.
                Only authorized reviewers can see submitted ID images. Approved images are
                scheduled for deletion seven days after approval. If you cancel a request,
                contact us to request image removal.
              </p>
              <p>
                With your permission, the app uses foreground location on your device to
                calculate nearby results. This feature does not send those coordinates to
                Kouponly servers. For notifications, we store your device’s push token,
                platform, and account association. When analytics are enabled, PostHog
                receives screen names, events such as search submissions and redemptions,
                basic app or device information, and an account identifier when you sign
                in. We do not send the text of your search in those events or record
                session replays.
              </p>
              <p>
                We use these details to run and secure accounts, verify student
                eligibility, support redemptions and referrals, deliver notifications, and
                improve the app. Our service providers include Supabase for app data,
                Resend for email, PostHog for analytics, and Expo, Apple, and Google for
                notifications. Vendors receive the redemption details they need to honor
                an offer. Kouponly accounts are for people aged 18 or older.
              </p>
            </section>
            <section>
              <h2>Delete your app account or data</h2>
              <p>
                Open Profile Details in the app or{' '}
                <a href="/delete-account">request deletion online</a>. We retain
                information only as needed for the purposes described here, including
                security, dispute resolution, and legal requirements. Some records and
                backups may remain for those reasons or until their normal deletion cycle.
              </p>
            </section>
            <section>
              <h2>Links to other platforms</h2>
              <p>
                Our site links to Instagram and LinkedIn. Those platforms handle
                information under their own privacy policies once you leave Kouponly.
              </p>
            </section>
            <section>
              <h2>Contact</h2>
              <p>
                For privacy questions, contact{' '}
                <a href="mailto:info@kouponly.in">info@kouponly.in</a>. We may update this
                policy as the product evolves, and will post the current version here.
              </p>
            </section>
          </div>
        </main>
      </div>
    </PublicPage>
  )
}

function TermsPage() {
  return (
    <PublicPage path="/terms">
      <div className="privacy-page">
        <main className="privacy-main">
          <p className="kicker">Terms and Conditions</p>
          <h1>Simple terms for using Kouponly.</h1>
          <p className="privacy-lede">Effective 15 August 2026</p>
          <div className="privacy-content">
            <section>
              <h2>Using Kouponly</h2>
              <p>
                Kouponly helps students discover relevant offers, experiences, and
                opportunities. By using this site, you agree to use it lawfully and not to
                misuse, disrupt, or attempt to gain unauthorised access to any part of it.
              </p>
            </section>
            <section>
              <h2>Waitlist information</h2>
              <p>
                Joining the waitlist does not guarantee access, membership, or
                availability of any offer. Launch timing, eligibility, and availability
                may change as Kouponly develops.
              </p>
            </section>
            <section>
              <h2>Offers and third-party services</h2>
              <p>
                Offers, events, and services may be provided by third parties. Their
                terms, availability, and fulfilment are their responsibility. Links to
                external platforms are provided for convenience and are governed by those
                platforms’ own terms.
              </p>
            </section>
            <section>
              <h2>Changes and contact</h2>
              <p>
                We may update these terms as the product evolves. For questions about
                these terms, contact{' '}
                <a href="mailto:info@kouponly.in">info@kouponly.in</a>.
              </p>
            </section>
          </div>
        </main>
      </div>
    </PublicPage>
  )
}

function SupportPage() {
  return (
    <PublicPage path="/support">
      <div className="privacy-page">
        <main className="privacy-main">
          <p className="kicker">Support</p>
          <h1>We’re here to help.</h1>
          <p className="privacy-lede">
            Questions about the Kouponly app? Send us an email and our team will get back
            to you.
          </p>
          <div className="privacy-content">
            <section>
              <h2>Contact our team</h2>
              <p>
                Email <a href="mailto:info@kouponly.in">info@kouponly.in</a> and include
                any details that will help us understand your question.
              </p>
            </section>
          </div>
        </main>
      </div>
    </PublicPage>
  )
}

function DeleteAccountPage() {
  return (
    <PublicPage path="/delete-account">
      <div className="privacy-page">
        <main className="privacy-main">
          <p className="kicker">Account and data deletion</p>
          <h1>Request deletion of your Kouponly account.</h1>
          <div className="privacy-content">
            <section>
              <h2>How to request deletion</h2>
              <p>
                Email us from the address associated with your Kouponly account. Include
                “Delete my Kouponly account” in the subject. We may contact you to verify
                that you own the account before processing the request.
              </p>
              <p>
                <a href="mailto:info@kouponly.in?subject=Delete%20my%20Kouponly%20account">
                  Request account deletion at info@kouponly.in
                </a>
              </p>
              <p>
                You can also delete your account from Profile Details in the Kouponly app.
              </p>
            </section>
            <section>
              <h2>What is deleted and what may be retained</h2>
              <p>
                After verifying your request, we remove your Kouponly account, profile,
                and account-owned avatar files. You can also use the email link above to
                request deletion of specific data, such as an uploaded student ID image.
                We may retain redemption, referral, or security records where needed for
                legal obligations, fraud prevention, or dispute resolution. Backups may
                remain until their normal deletion cycle. Data stored locally on your
                device may remain until you clear the app’s storage or uninstall it. See
                our <a href="/privacy">Privacy Policy</a> for more details.
              </p>
            </section>
          </div>
        </main>
      </div>
    </PublicPage>
  )
}

function AdminPage() {
  const [authenticated, setAuthenticated] = useState(false)
  const [status, setStatus] = useState<AdminStatus>('idle')
  const [message, setMessage] = useState('')
  const [entries, setEntries] = useState<WaitlistEntry[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [loadingEntries, setLoadingEntries] = useState(false)
  const [metrics, setMetrics] = useState<{ event: string; count: number }[] | null>(null)
  async function loadMetrics() {
    try {
      const response = await fetch('/api/admin/conversions')
      if (response.ok) {
        const data = await response.json()
        setMetrics(data.metrics)
      }
    } catch {
      /* No analytics available locally. */
    }
  }

  const loadEntries = async (offset = 0) => {
    setLoadingEntries(true)
    setMessage('')
    try {
      const response = await fetch(
        '/api/admin/entries?limit=100&offset=' + offset + '&request=' + Date.now(),
      )
      const data = (await response.json()) as {
        entries?: WaitlistEntry[]
        count?: number
        message?: string
      }
      if (response.status === 401) {
        setAuthenticated(false)
        setEntries([])
        setTotal(null)
        return
      }
      if (!response.ok || !Array.isArray(data.entries)) {
        setMessage(data.message ?? 'Unable to load waitlist entries.')
        return
      }
      setEntries((current) =>
        offset === 0 ? data.entries! : [...current, ...data.entries!],
      )
      if (typeof data.count === 'number') setTotal(data.count)
    } catch {
      setMessage('Unable to load waitlist entries.')
    } finally {
      setLoadingEntries(false)
    }
  }

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    setStatus('submitting')
    setMessage('')
    const credentials = new FormData(form)

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: String(credentials.get('email') ?? ''),
          password: String(credentials.get('password') ?? ''),
        }),
      })
      const data = (await response.json()) as { message?: string }
      if (!response.ok) {
        setStatus('error')
        setMessage(data.message ?? 'Unable to sign in.')
        return
      }
      setAuthenticated(true)
      setStatus('idle')
      form.reset()
      void loadEntries()
      void loadMetrics()
    } catch {
      setStatus('error')
      setMessage('Unable to sign in. Check your connection and try again.')
    }
  }

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' })
    setAuthenticated(false)
    setEntries([])
    setTotal(null)
    setMetrics(null)
    setMessage('')
  }

  return (
    <div className="admin-page">
      <header className="admin-header">
        <a className="site-logo" href="/" aria-label="Kouponly home">
          <Brand onDark />
        </a>
        {authenticated ? (
          <button className="admin-logout" type="button" onClick={handleLogout}>
            Sign out
          </button>
        ) : (
          <a className="admin-header__back" href="/waitlist">
            Waitlist <span aria-hidden="true">↗</span>
          </a>
        )}
      </header>
      <main className="admin-main">
        {!authenticated ? (
          <section className="admin-login" aria-labelledby="admin-title">
            <p className="kicker">Private workspace</p>
            <h1 id="admin-title">Waitlist records.</h1>
            <p>Sign in to review the details submitted by prospective members.</p>
            <form onSubmit={handleLogin}>
              <label>
                Administrator email
                <input name="email" type="email" autoComplete="username" required />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              <button type="submit" disabled={status === 'submitting'}>
                {status === 'submitting' ? 'Signing in…' : 'Open waitlist'}
              </button>
              {message ? (
                <p className="admin-message" role="alert">
                  {message}
                </p>
              ) : null}
            </form>
          </section>
        ) : (
          <section className="admin-records" aria-labelledby="records-title">
            <div className="admin-records__heading">
              <div>
                <p className="kicker">Waitlist administration</p>
                <h1 id="records-title">Every signup, in one place.</h1>
              </div>
              <div className="admin-records__actions">
                <div className="admin-total" aria-live="polite">
                  <strong>{total === null ? '—' : total.toLocaleString()}</strong>
                  <span>total signups</span>
                </div>
                <a className="admin-export" href="/api/admin/export">
                  Export CSV <span aria-hidden="true">↓</span>
                </a>
                <a className="admin-export" href="/api/admin/event-rsvps">
                  Export event RSVPs
                </a>
              </div>
            </div>
            {message ? (
              <p className="admin-message" role="alert">
                {message}
              </p>
            ) : null}
            <section className="admin-metrics">
              <h2>Website conversions · Last 30 days</h2>
              <p>
                Clicks measure intent, not completed installs or social follows.
                Submissions count only successful email deliveries.
              </p>
              {metrics === null ? (
                <p>Conversion data unavailable.</p>
              ) : metrics.length === 0 ? (
                <p>No conversion events yet.</p>
              ) : (
                <dl>
                  {metrics
                    .filter((m) => !m.event.includes('@'))
                    .map((m) => (
                      <div key={m.event}>
                        <dt>{m.event.replaceAll('_', ' ')}</dt>
                        <dd>{m.count.toLocaleString()}</dd>
                      </div>
                    ))}
                </dl>
              )}
              {metrics?.some((m) => m.event.includes('@')) && (
                <details>
                  <summary>Breakdown by page</summary>
                  <dl>
                    {metrics
                      .filter((m) => m.event.includes('@'))
                      .map((m) => {
                        const [event, page] = m.event.split('@')
                        return (
                          <div key={m.event}>
                            <dt>
                              {event.replaceAll('_', ' ')} · {page}
                            </dt>
                            <dd>{m.count.toLocaleString()}</dd>
                          </div>
                        )
                      })}
                  </dl>
                </details>
              )}
            </section>
            <div className="admin-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Mobile</th>
                    <th scope="col">Instagram</th>
                    <th scope="col">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{entry.name}</td>
                      <td>
                        <a href={'mailto:' + entry.email}>{entry.email}</a>
                      </td>
                      <td>
                        <a href={'tel:' + entry.phone.replaceAll(' ', '')}>
                          {entry.phone}
                        </a>
                      </td>
                      <td>
                        {entry.instagram_handle ? (
                          <a
                            href={
                              'https://www.instagram.com/' + entry.instagram_handle + '/'
                            }
                            target="_blank"
                            rel="noreferrer"
                          >
                            @{entry.instagram_handle}
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{new Date(entry.created_at + 'Z').toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loadingEntries && entries.length === 0 ? (
                <p className="admin-empty">No one has joined the waitlist yet.</p>
              ) : null}
            </div>
            {entries.length < (total ?? 0) ? (
              <button
                className="admin-load-more"
                type="button"
                disabled={loadingEntries}
                onClick={() => void loadEntries(entries.length)}
              >
                {loadingEntries ? 'Loading…' : 'Load more signups'}
              </button>
            ) : null}
          </section>
        )}
      </main>
    </div>
  )
}

export default function App({
  pathname = typeof window === 'undefined' ? '/' : window.location.pathname,
}: { pathname?: string } = {}) {
  useEffect(() => {
    const page = canonicalPage(pathname)
    const metadata = lifestyleMetadata[page]
    const social = socialMetadata(page)
    const url = `https://kouponly.in${page}`
    document.title = metadata.title
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url)
    const tags = {
      'meta[name="description"]': metadata.description,
      'meta[property="og:title"]': metadata.title,
      'meta[property="og:description"]': metadata.description,
      'meta[property="og:url"]': url,
      'meta[property="og:image"]': social.url,
      'meta[property="og:image:width"]': String(social.width),
      'meta[property="og:image:height"]': String(social.height),
      'meta[property="og:image:alt"]': social.alt,
      'meta[name="twitter:image"]': social.url,
      'meta[name="twitter:title"]': metadata.title,
      'meta[name="twitter:description"]': metadata.description,
      'meta[name="robots"]': noIndexPaths.includes(page)
        ? 'noindex, follow'
        : 'index, follow',
    }
    Object.entries(tags).forEach(([selector, content]) => {
      document.querySelector(selector)?.setAttribute('content', content)
    })
  }, [pathname])
  const path = pathname.replace(/\/$/, '')
  if (isGuidePath(path)) return <SeoGuidePage path={path} />
  if (path === '/investment' || path === '/investors') return <PublicInvestorPage />
  if (path === '/students') return <StudentsPage />
  if (path === '/brands' || path === '/for-businesses') return <BusinessPage />
  if (path === '/community' || path === '/blog') return <CommunityPage />
  if (path === '/careers') return <CareersPage />
  if (path === '/events') return <EventsPage />
  if (path === '/workshops') return <WorkshopsPage />
  if (path === '/ugc-marketing') return <CreatorPage />
  if (path === '/contact') return <ContactPage />

  if (pathname === '/founders' || pathname === '/founders/') {
    return <AboutPage />
  }

  if (pathname === '/admin' || pathname === '/admin/') {
    return <AdminPage />
  }

  if (pathname === '/waitlist' || pathname === '/waitlist/') {
    return <WaitlistPage />
  }

  if (pathname === '/privacy' || pathname === '/privacy/') {
    return <PrivacyPage />
  }

  if (pathname === '/terms' || pathname === '/terms/') {
    return <TermsPage />
  }

  if (pathname === '/support' || pathname === '/support/') {
    return <SupportPage />
  }

  if (pathname === '/delete-account' || pathname === '/delete-account/') {
    return <DeleteAccountPage />
  }

  return path === '' ? <StudentHome /> : <NotFound />
}
