import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { guidePaths, getGuide } from './seo-guides'
import { lifestyleMetadata, pageStructuredData } from './lifestyle-metadata'

describe('Kouponly student ecosystem home', () => {
  it('connects students and brands to distinct paths from Home', () => {
    render(<App pathname="/" />)
    const main = within(screen.getByRole('main'))
    expect(main.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Live your student life to the fullest.',
    )
    expect(main.getByRole('link', { name: /Explore experiences/ })).toHaveAttribute(
      'href',
      '#discover',
    )
    expect(main.getByRole('link', { name: /For brands/ })).toHaveAttribute(
      'href',
      '/brands',
    )
    expect(main.getByRole('link', { name: /Explore events/ })).toHaveAttribute(
      'href',
      '/events',
    )
    expect(main.getByRole('link', { name: /Explore workshops/ })).toHaveAttribute(
      'href',
      '/workshops',
    )
    expect(
      main.getByRole('link', { name: /Explore creator opportunities/ }),
    ).toHaveAttribute('href', '/ugc-marketing#creators')
    expect(main.getByRole('link', { name: /Join WhatsApp/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute(
      'href',
      '#main-content',
    )
  })

  it.each([
    '/',
    '/students',
    '/brands',
    '/events',
    '/founders',
    '/investment',
    '/careers',
    '/contact',
    '/community',
    '/privacy',
    '/terms',
    '/support',
    '/delete-account',
    ...guidePaths,
  ])('shares the same navigation and footer on %s', (pathname) => {
    render(<App pathname={pathname} />)
    const nav = within(screen.getByRole('navigation', { name: 'Main navigation' }))
    const footer = within(screen.getByRole('contentinfo'))
    for (const [name, href] of [
      ['Home', '/'],
      ['For Students', '/students'],
      ['For Brands', '/brands'],
      ['Events', '/events'],
      ['Community', '/community'],
    ]) {
      expect(nav.getByRole('link', { name })).toHaveAttribute('href', href)
      expect(footer.getByRole('link', { name })).toHaveAttribute('href', href)
    }
    for (const [name, href] of [
      ['Founders', '/founders'],
      ['Investors', '/investment'],
      ['Careers', '/careers'],
      ['Contact us', '/contact'],
    ]) {
      expect(
        nav.queryByRole('link', {
          name: name === 'Contact us' ? 'Contact' : name,
        }),
      ).not.toBeInTheDocument()
      expect(footer.getByRole('link', { name })).toHaveAttribute('href', href)
    }
  })

  it('keeps product metadata free of unsupported pricing claims', () => {
    render(<App pathname="/" />)
    expect(JSON.stringify(lifestyleMetadata)).not.toMatch(/\bfree\b/i)
    const schema = pageStructuredData('/', {
      apple: 'https://apps.apple.com/in/app/kouponly/id6804283601',
    })
    expect(JSON.stringify(schema)).not.toMatch(/\bfree\b|"price":0|"offers"/i)
  })

  it('offers three brand partnership paths and a working enquiry form', () => {
    render(<App pathname="/brands" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Bring your brand into student life.',
    )
    for (const interest of ['venue-events', 'creator-campaign', 'brand-distribution']) {
      expect(
        screen
          .getAllByRole('link', { name: 'Enquire about this' })
          .some(
            (link) =>
              link.getAttribute('href') === '/brands?interest=' + interest + '#apply',
          ),
      ).toBe(true)
    }
    expect(screen.getByLabelText('Partnership interest')).toBeInTheDocument()
    expect(screen.getByLabelText('Business name')).toBeRequired()
  })

  it('returns focus to the navigation toggle when Escape closes the menu', () => {
    const { container } = render(<App pathname="/" />)
    // jsdom does not apply responsive media queries; expose the mobile control.
    const menu = container.querySelector<HTMLButtonElement>('.kp-menu')!
    menu.style.display = 'flex'
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(menu).toHaveFocus()
  })

  it('keeps event discovery and app download accessible in navigation', () => {
    render(<App pathname="/" />)
    expect(
      within(screen.getByRole('banner')).getByRole('link', { name: 'Explore events' }),
    ).toHaveAttribute('href', '/events')
    expect(
      within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Get the app' }),
    ).toHaveAttribute('href', '/download')
  })

  it('links students to events, learning, creators and campus leadership', () => {
    render(<App pathname="/students" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Make college life yours.',
    )
    expect(screen.getByRole('link', { name: 'Explore workshops' })).toHaveAttribute(
      'href',
      '/workshops',
    )
    expect(screen.getByRole('link', { name: 'Become a creator' })).toHaveAttribute(
      'href',
      '/ugc-marketing#creators',
    )
    expect(
      screen.getByRole('link', { name: 'Apply to be an ambassador' }),
    ).toHaveAttribute('href', '/careers#ambassador-apply')
    expect(document.title).toBe(lifestyleMetadata['/students'].title)
  })

  it('renders dedicated creator and workshop destinations', () => {
    const { rerender } = render(<App pathname="/ugc-marketing" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Create with Kouponly.',
    )
    expect(screen.getByRole('link', { name: 'For brands' })).toHaveAttribute(
      'href',
      '/brands?interest=creator-campaign#apply',
    )
    rerender(<App pathname="/workshops" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Learn by doing.')
  })

  it('shows two founders only and includes an ambassador careers page', () => {
    const team = render(<App pathname="/founders" />)
    expect(screen.getByRole('heading', { name: 'Neil Jose Pillard' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Aazam Thakur' })).toBeInTheDocument()
    expect(team.container.querySelectorAll('.kp-founders article')).toHaveLength(2)
    team.unmount()
    render(<App pathname="/careers" />)
    expect(
      screen.getByRole('heading', { name: /Be a student ambassador/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Apply by email/i })).toHaveAttribute(
      'href',
      expect.stringContaining('mailto:info@kouponly.in'),
    )
  })

  it('renders the waitlist route with the exact live count', async () => {
    window.history.replaceState(null, '', '/waitlist')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ count: 1234 }),
      }),
    )

    render(<App />)

    expect(await screen.findByText('1,234')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Save your spot.' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Get early access to Kouponly.' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Your name' })).toBeRequired()
    expect(screen.getByRole('textbox', { name: /Mobile number/i })).toBeRequired()
    expect(screen.getByRole('textbox', { name: /Instagram handle/i })).not.toBeRequired()
    expect(screen.getByRole('combobox', { name: 'Country code' })).toHaveValue('IN')
    expect(
      screen.getByRole('button', { name: 'Waiting for verification…' }),
    ).toBeDisabled()
    expect(screen.getByText('Checking verification…')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '@kouponly' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/kouponly/',
    )

    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
  })

  it('enables waitlist signup only after verification succeeds', async () => {
    window.history.replaceState(null, '', '/waitlist')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ count: 1234 }),
      }),
    )

    let verificationCallback: ((token: string) => void) | undefined
    let verificationErrorCallback: (() => void) | undefined
    const resetTurnstile = vi.fn()
    window.turnstile = {
      render: (_container, options) => {
        verificationCallback = options.callback
        verificationErrorCallback = options['error-callback']
        return 'widget-1'
      },
      remove: vi.fn(),
      reset: resetTurnstile,
    }

    render(<App />)

    expect(
      screen.getByRole('button', { name: 'Waiting for verification…' }),
    ).toBeDisabled()

    await act(async () => verificationErrorCallback?.())

    expect(
      screen.getByText(
        'Verification could not load. Check your connection or privacy blocker.',
      ),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry verification' }))
    expect(resetTurnstile).toHaveBeenCalledWith('widget-1')

    await act(async () => verificationCallback?.('verified-token'))

    expect(screen.getByText('Verification complete.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Join the waitlist' })).toBeEnabled()

    delete window.turnstile
    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
  })

  it('replaces the form with the waitlist confirmation after signup', async () => {
    window.history.replaceState(null, '', '/waitlist')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) =>
        Promise.resolve({
          ok: true,
          json: async () =>
            url === '/api/waitlist/count' ? { count: 1234 } : { count: 1235 },
        }),
      ),
    )

    let verificationCallback: ((token: string) => void) | undefined
    window.turnstile = {
      render: (_container, options) => {
        verificationCallback = options.callback
        return 'widget-1'
      },
      remove: vi.fn(),
      reset: vi.fn(),
    }

    const { container } = render(<App />)
    await act(async () => verificationCallback?.('verified-token'))

    fireEvent.change(screen.getByRole('textbox', { name: 'Your name' }), {
      target: { value: 'Aarav Sharma' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), {
      target: { value: 'aarav@example.com' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: /Mobile number/i }), {
      target: { value: '9876543210' },
    })
    fireEvent.submit(container.querySelector('#waitlist-form')!)

    expect(
      await screen.findByRole('heading', {
        name: "Congratulations, you're in the waitlist.",
      }),
    ).toBeInTheDocument()

    delete window.turnstile
    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
  })

  it('renders a privacy policy at its stable route', () => {
    window.history.replaceState(null, '', '/privacy')

    render(<App />)

    expect(
      screen.getByRole('heading', { name: 'Your information, plainly explained.' }),
    ).toBeInTheDocument()
    expect(screen.getByText('What we collect')).toBeInTheDocument()
    expect(
      within(screen.getByRole('banner')).getByRole('link', { name: 'Explore events' }),
    ).toHaveAttribute('href', '/events')

    window.history.replaceState(null, '', '/')
  })

  it('renders terms and conditions at its stable route', () => {
    window.history.replaceState(null, '', '/terms')

    render(<App />)

    expect(
      screen.getByRole('heading', { name: 'Simple terms for using Kouponly.' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Waitlist information')).toBeInTheDocument()

    window.history.replaceState(null, '', '/')
  })

  it('renders support at its stable route', () => {
    window.history.replaceState(null, '', '/support')

    render(<App />)

    expect(
      screen.getByRole('heading', { name: 'We’re here to help.' }),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'info@kouponly.in' }),
    ).toHaveAttribute('href', 'mailto:info@kouponly.in')

    window.history.replaceState(null, '', '/')
  })

  it('renders the account deletion request at its stable route', () => {
    window.history.replaceState(null, '', '/delete-account')

    render(<App />)

    expect(
      screen.getByRole('heading', { name: 'Request deletion of your Kouponly account.' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Request account deletion at info@kouponly.in' }),
    ).toHaveAttribute(
      'href',
      'mailto:info@kouponly.in?subject=Delete%20my%20Kouponly%20account',
    )

    window.history.replaceState(null, '', '/')
  })
})

describe('Public events and RSVP', () => {
  it('adds Events navigation and shows an empty calendar without invented events', () => {
    const { container } = render(<App pathname="/events" />)
    expect(
      within(screen.getByRole('banner')).getByRole('link', { name: 'Events' }),
    ).toHaveAttribute('href', '/events')
    expect(
      screen.getByRole('heading', { name: 'Nothing scheduled yet.' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'RSVP now' })).not.toBeInTheDocument()
    expect(container.querySelector('.kp-event-empty img')).toBeInTheDocument()
  })
  it('opens the local four-field RSVP form and accurately reports simulated delivery', async () => {
    window.history.replaceState(null, '', '/events?preview=1')
    const request = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ ok: true, preview: true }) })
    vi.stubGlobal('fetch', request)
    try {
      render(<App pathname="/events" />)
      fireEvent.click(await screen.findByRole('button', { name: 'RSVP now' }))
      for (const [label, value] of [
        ['Full name', 'QA student'],
        ['Email address', 'qa@example.invalid'],
        ['Phone number', '+91 9876543210'],
        ['College or university', 'QA college'],
      ]) {
        const input = screen.getByLabelText(label)
        expect(input).toBeRequired()
        fireEvent.change(input, { target: { value } })
      }
      fireEvent.click(screen.getByRole('button', { name: 'Confirm RSVP' }))
      expect(await screen.findByRole('status')).toHaveTextContent('no email was sent')
      expect(request).toHaveBeenCalledWith(
        '/api/rsvp',
        expect.objectContaining({ method: 'POST' }),
      )
    } finally {
      vi.unstubAllGlobals()
      window.history.replaceState(null, '', '/')
    }
  })
})

describe('Public investor overview', () => {
  it.each(['/investment', '/investors'])(
    'shows only the public investor overview at %s',
    (pathname) => {
      const { container } = render(<App pathname={pathname} />)
      const main = within(screen.getByRole('main'))
      expect(main.getByRole('heading', { level: 1 })).toHaveTextContent(
        "Building for India's student economy.",
      )
      expect(main.getByText('1,100+')).toBeInTheDocument()
      expect(main.getByText('50+')).toBeInTheDocument()
      expect(main.getByText('45M')).toBeInTheDocument()
      expect(main.getByText('Neil Jose Pillard')).toBeInTheDocument()
      expect(main.getByText('Aazam Thakur')).toBeInTheDocument()
      expect(main.getByText(/Vallathol Junction/)).toBeInTheDocument()
      expect(main.getByRole('link', { name: 'info@kouponly.in' })).toHaveAttribute(
        'href',
        'mailto:info@kouponly.in?subject=Kouponly%20investor%20enquiry',
      )
      expect(
        main.queryByText(/revenue projections|use of funds|raising \$|for 5% equity/i),
      ).not.toBeInTheDocument()
      expect(container.querySelector('.investor-page')).not.toBeInTheDocument()
      expect(document.title).toContain('Investor Enquiries')
    },
  )
})

describe('Campus ambassador navigation', () => {
  it('connects the student CTA and mobile navigation to the same form', () => {
    const { rerender } = render(<App pathname="/students" />)
    expect(
      within(screen.getByRole('main')).getByRole('link', {
        name: 'Apply to be an ambassador',
      }),
    ).toHaveAttribute('href', '/careers#ambassador-apply')
    expect(document.querySelector('.kp-mobile-ambassador-link')).toHaveAttribute(
      'href',
      '/careers#ambassador-apply',
    )
    rerender(<App pathname="/careers" />)
    const form = document.getElementById('ambassador-apply')!
    expect(within(form).getByLabelText('Your name')).toBeRequired()
    expect(within(form).getByLabelText('College or university')).toBeRequired()
  })
  it('focuses the form heading after arriving on the application fragment', async () => {
    const previous =
      window.location.pathname + window.location.search + window.location.hash
    window.history.replaceState(null, '', '/careers#ambassador-apply')
    try {
      render(<App pathname="/careers" />)
      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: 'Apply to be a Campus Ambassador.' }),
        ).toHaveFocus()
      })
    } finally {
      window.history.replaceState(null, '', previous)
    }
  })
})

describe('Search landing pages', () => {
  it.each(guidePaths)(
    'renders distinct, indexable content and conversion links for %s',
    (path) => {
      const guide = getGuide(path)
      render(<App pathname={path} />)
      const main = within(screen.getByRole('main'))
      expect(main.getAllByRole('heading', { level: 1 })).toHaveLength(1)
      expect(main.getByRole('heading', { level: 1 })).toHaveTextContent(guide.heading)
      expect(
        main.getByRole('link', {
          name:
            guide.audience === 'business'
              ? 'Apply to become a vendor'
              : 'Find offers in the app',
        }),
      ).toHaveAttribute(
        'href',
        guide.audience === 'business' ? '/brands#apply' : '/download',
      )
      expect(document.title).toBe(guide.title)
      expect(main.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument()
      expect(new Set(guide.sections.map((section) => section.heading)).size).toBe(
        guide.sections.length,
      )
      expect(JSON.stringify(pageStructuredData(path, {}))).toContain(
        'https://kouponly.in' + path,
      )
    },
  )
  it('links guides from the relevant audience pages', () => {
    const { rerender } = render(<App pathname="/students" />)
    for (const path of guidePaths.filter(
      (path) => getGuide(path).audience === 'student',
    )) {
      expect(
        within(screen.getByRole('main')).getByRole('link', {
          name: getGuide(path).label,
        }),
      ).toHaveAttribute('href', path)
    }
    rerender(<App pathname="/brands" />)
    for (const path of guidePaths.filter(
      (path) => getGuide(path).audience === 'business',
    )) {
      expect(
        within(screen.getByRole('main')).getByRole('link', {
          name: getGuide(path).label,
        }),
      ).toHaveAttribute('href', path)
    }
  })
})
