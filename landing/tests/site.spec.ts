import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { guidePaths } from '../src/seo-guides'

const routes = [
  '/',
  '/students',
  '/brands',
  '/community',
  '/events',
  '/founders',
  '/investment',
  '/careers',
  '/contact',
  '/support',
  '/privacy',
  '/terms',
  '/delete-account',
  ...guidePaths,
]
test('all public pages are accessible and responsive', async ({ page }) => {
  test.setTimeout(120_000)
  for (const route of routes) {
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      route,
    ).toBe(0)
    const results = await new AxeBuilder({ page }).analyze()
    expect
      .soft(
        results.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => ({ target: n.target, detail: n.failureSummary })),
        })),
        route,
      )
      .toEqual([])
  }
})
test('navigation and eligibility', async ({ page }) => {
  await page.goto('/')
  const header = page.getByRole('banner')
  if (await header.getByRole('button', { name: 'Menu' }).isVisible())
    await header.getByRole('button', { name: 'Menu' }).click()
  await expect(header.getByRole('link', { name: 'Explore events' })).toHaveAttribute(
    'href',
    '/events',
  )
  await page.goto('/students')
  await expect(page.getByRole('link', { name: 'Explore workshops' })).toHaveAttribute(
    'href',
    '/workshops',
  )
  await expect(page.getByRole('link', { name: 'Become a creator' })).toHaveAttribute(
    'href',
    '/ugc-marketing#creators',
  )
  await page.goto('/community')
  await expect(page.getByRole('link', { name: 'Join WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/chat\.whatsapp\.com\//,
  )
  await expect(page.getByAltText(/Red Bull being handed/)).toBeVisible()
  await page.goto('/download')
  await expect(
    page.getByRole('link', { name: 'Download on the App Store' }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Get it on Google Play' })).toBeVisible()
})
test('vendor and enquiry forms submit locally', async ({ page }) => {
  await page.goto('/brands#apply')
  await page.getByLabel('Your name').fill('Local test')
  await page.getByLabel('Email address').fill('test@example.invalid')
  await page.getByLabel('Business name').fill('Local Test Cafe')
  await page.getByLabel('Phone number').fill('5550100000')
  await page.getByLabel('City').fill('Kochi')
  await expect(page.getByLabel('Business category')).toHaveCount(0)
  const optionalDetails = page.getByLabel(
    'Tell us about your business and proposed offers',
  )
  if (await optionalDetails.isVisible())
    await optionalDetails.fill('Synthetic QA application only')
  await page.getByRole('button', { name: 'Submit application' }).click()
  await expect(page.getByRole('status')).toContainText('No email was sent')
  await page.goto('/contact')
  await expect(page.locator('main form')).toHaveCount(0)
  await expect(page.locator('main a[href="mailto:info@kouponly.in"]')).toBeVisible()
})
test('legacy links redirect', async ({ page }) => {
  for (const [old, target] of [
    ['/for-businesses', '/brands'],
    ['/team', '/founders'],
    ['/blog', '/community'],
    ['/partner-with-us', '/brands#apply'],
  ]) {
    await page.goto(old)
    await expect(page).toHaveURL(new RegExp(target + '$'))
  }
})

test('responsive layout and ambassador form submit locally', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  expect(await page.getByRole('heading', { level: 1 }).innerText()).toMatch(
    /Live your student life to the fullest./i,
  )
  await expect(page.locator('.pb-benefits')).toBeHidden()
  const header = page.getByRole('banner')
  const height = (await header.boundingBox())?.height
  await page.evaluate(() => window.scrollTo(0, 900))
  if ((testInfo.project.use.viewport?.width ?? 0) > 900)
    expect((await header.boundingBox())?.height).toBe(height)
  await page.goto('/careers#ambassador-apply')
  await page.getByLabel('Your name').fill('Local test')
  await page.getByLabel('Email address').fill('test@example.invalid')
  await page.getByLabel('College or university').fill('Test college')
  await page.getByLabel('City').fill('Kochi')
  await page
    .getByLabel('Why would you like to become a Campus Ambassador?')
    .fill('Synthetic QA only')
  await page.getByRole('button', { name: 'Submit application' }).click()
  await expect(page.getByRole('status')).toContainText('No email was sent')
})

test('events page has an honest empty state and a local RSVP preview', async ({
  page,
}) => {
  await page.goto('/events')
  await expect(
    page.getByRole('heading', { name: 'Nothing scheduled yet.' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'RSVP now' })).toHaveCount(0)
  await page.goto('/events?preview=1')
  await page.getByRole('button', { name: 'RSVP now' }).click()
  await page.getByLabel('Full name').fill('Synthetic QA attendee')
  await page.getByLabel('Email address').fill('qa@example.invalid')
  await page.getByLabel('Phone number').fill('+91 9876543210')
  await page.getByLabel('College or university').fill('Test college')
  await page.getByRole('button', { name: 'Confirm RSVP' }).click()
  await expect(page.getByRole('status')).toContainText('no email was sent')
})

test('experience destinations have responsive layouts and meaningful headings', async ({
  page,
}) => {
  for (const [route, title] of [
    ['/', 'Live your student life to the fullest.'],
    ['/students', 'Make college life yours.'],
    ['/brands', 'Bring your brand into student life.'],
    ['/workshops', 'Learn by doing.'],
    ['/ugc-marketing', 'Create with Kouponly.'],
    ['/community', 'Find your people.'],
    ['/events', 'Get together.'],
  ]) {
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBe(0)
  }
})

test('interior page positioning and footer links remain unobstructed', async ({
  page,
}) => {
  for (const route of routes.filter((route) => route !== '/')) {
    await page.goto(route)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const footer = page.getByRole('contentinfo')
    await expect(footer).not.toHaveClass(/kp-footer--reveal/)
    const geometry = await page.evaluate(() => {
      const main = document.querySelector('#main-content')!.getBoundingClientRect()
      const foot = document.querySelector('.kp-footer')!.getBoundingClientRect()
      return {
        mainBottom: main.bottom,
        footerTop: foot.top,
        overflow:
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    })
    expect(geometry.footerTop, route).toBeGreaterThanOrEqual(geometry.mainBottom - 1)
    expect(geometry.overflow, route).toBe(0)
    const link = footer.getByRole('link', { name: 'Founders', exact: true })
    await link.scrollIntoViewIfNeeded()
    await link.click({ trial: true })
  }

  await page.goto('/contact')
  const office = (await page.locator('.kp-contact-office').boundingBox())!
  const socials = (await page
    .locator('.kp-contact-options .kp-social-icons')
    .boundingBox())!
  expect(socials.y - office.y - office.height).toBeGreaterThanOrEqual(23)

  await page.goto('/privacy')
  for (const section of await page.locator('.privacy-content section').all())
    await expect(section.locator('h2')).toHaveCount(1)
})

test('brand objectives populate the enquiry form', async ({ page }) => {
  await page.goto('/brands')
  const campaign = page
    .locator('.kw-info-grid article')
    .filter({ hasText: 'Run a creator campaign' })
  await campaign.getByRole('link', { name: 'Enquire about this' }).click()
  await expect(page).toHaveURL(/interest=creator-campaign#apply$/)
  await expect(page.getByLabel('Partnership interest')).toHaveValue('creator-campaign')
  await expect(page.getByLabel('Tell us about your goals')).toBeVisible()
})

test('home discovery and brand paths navigate to their destinations', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('link', { name: /Explore experiences/ }).click()
  await expect(page).toHaveURL(/#discover$/)
  await page.getByRole('link', { name: /Explore workshops/ }).click()
  await expect(page).toHaveURL(/\/workshops$/)
  await page.goto('/')
  await page
    .locator('main')
    .getByRole('link', { name: /For brands/ })
    .click()
  await expect(page).toHaveURL(/\/brands$/)
})

test('ambassador links land at the application form', async ({ page }) => {
  await page.goto('/students')
  await page
    .locator('main')
    .getByRole('link', { name: 'Apply to be an ambassador' })
    .click()
  await expect(page).toHaveURL(/\/careers#ambassador-apply$/)
  await expect(page.locator('#ambassador-form-title')).toBeFocused()
  await expect(page.locator('#ambassador-apply').getByLabel('Your name')).toBeInViewport()
  if (page.viewportSize()!.width <= 1100) {
    await page.goto('/')
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'Apply as a campus ambassador' }).click()
    await expect(page).toHaveURL(/\/careers#ambassador-apply$/)
    await expect(page.locator('#ambassador-form-title')).toBeFocused()
    await expect(
      page.locator('#ambassador-apply').getByLabel('Your name'),
    ).toBeInViewport()
  }
})

test('shared mobile header, compact footer and immediately visible store badges', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const width = page.viewportSize()!.width
  test.skip(width > 1100, 'Mobile and tablet navigation only')
  await page.goto('/')
  for (const badge of await page
    .locator('.pb-stores, .pb-stores img, .pb-stores a')
    .all()) {
    await expect(badge).toHaveCSS('animation-name', 'none')
    await expect(badge).toHaveCSS('opacity', '1')
  }
  const selectors = [
    'header .kp-logo',
    'header .pb-header-actions .pb-nav-app',
    'header .kp-menu',
  ]
  const baseline = await Promise.all(
    selectors.map((selector) => page.locator(selector).boundingBox()),
  )
  for (const route of [...routes, '/waitlist', '/not-found']) {
    await page.goto(route)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    for (const [i, selector] of selectors.entries()) {
      const box = (await page.locator(selector).boundingBox())!
      expect(Math.abs(box.x - baseline[i]!.x), route + selector).toBeLessThan(2)
      expect(Math.abs(box.width - baseline[i]!.width), route + selector).toBeLessThan(2)
    }
    const footer = page.getByRole('contentinfo')
    await expect(footer.getByRole('link', { name: 'Privacy', exact: true })).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      route,
    ).toBe(0)
  }
})

test('mobile legal and support documents have readable single-column spacing', async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width > 900, 'Mobile document layout')
  for (const route of ['/privacy', '/terms', '/support', '/delete-account']) {
    await page.goto(route)
    const result = await page.evaluate(() => {
      const main = document.querySelector('.privacy-main')!
      const box = main.getBoundingClientRect()
      const sections = [...main.querySelectorAll('.privacy-content section')]
      return {
        margin: box.left,
        overflow:
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
        sections: sections.map((section) => ({
          direction: getComputedStyle(section).flexDirection,
          padding: parseFloat(getComputedStyle(section).paddingTop),
        })),
        paragraphs: [...main.querySelectorAll('.privacy-content p')].map((p) => ({
          font: parseFloat(getComputedStyle(p).fontSize),
          line: parseFloat(getComputedStyle(p).lineHeight),
        })),
      }
    })
    expect(result.overflow, route).toBe(0)
    expect(result.margin, route).toBeGreaterThanOrEqual(19)
    for (const section of result.sections) {
      expect(section.direction, route).toBe('column')
      expect(section.padding, route).toBeGreaterThanOrEqual(24)
    }
    for (const paragraph of result.paragraphs) {
      expect(paragraph.font, route).toBeGreaterThanOrEqual(16)
      expect(paragraph.line / paragraph.font, route).toBeGreaterThanOrEqual(1.6)
    }
  }
})

test('capture every public route for visual regression review', async ({
  page,
}, testInfo) => {
  test.skip(!process.env.CAPTURE_VISUALS, 'Opt in to full-page screenshot artifacts')
  test.setTimeout(180_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const route of [...routes, '/download']) {
    await page.goto(route)
    await page.evaluate(() => document.fonts.ready)
    await page.locator('img[loading="lazy"]').evaluateAll((images) => {
      images.forEach((img) => img.setAttribute('loading', 'eager'))
    })
    await page.evaluate(() =>
      Promise.all([...document.images].map((img) => img.decode().catch(() => {}))),
    )
    await page.screenshot({
      path: testInfo.outputPath(
        (route === '/' ? 'home' : route.slice(1).replaceAll('/', '-')) + '.png',
      ),
      fullPage: true,
      animations: 'disabled',
    })
  }
})
