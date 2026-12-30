import { describe, expect, it } from 'vitest'
import { onRequest } from '../../functions/download'

const stores = {
  APP_STORE_URL: 'https://apps.apple.com/app/id6804283601',
  GOOGLE_PLAY_URL: 'https://play.google.com/store/apps/details?id=com.kouponly.app',
}
const unavailable = { APP_STORE_URL: '', GOOGLE_PLAY_URL: '' }
const whatsappInvite = 'https://chat.whatsapp.com/LAouVrsKlRxGPVMJWhWYZv?s=sh&p=i&iam=2'

function download(
  agent: string,
  env: Parameters<typeof onRequest>[0]['env'] = stores,
  method = 'GET',
  path = '/download',
) {
  return onRequest({
    request: new Request(`https://kouponly.in${path}`, {
      method,
      headers: { 'User-Agent': agent },
    }),
    env,
  })
}

describe('QR download endpoint', () => {
  it('shows both store links on desktop when an APK is also configured', async () => {
    const apk =
      'https://github.com/aazam-gh/Kouponlyappv3/releases/download/android-v1.0.2-25/Kouponly.apk'
    const response = download('Desktop', { ...stores, ANDROID_APK_URL: apk })
    const html = await response.text()
    const page = new DOMParser().parseFromString(html, 'text/html')
    expect(
      page.querySelector('a[href="/download?store=ios"]')?.getAttribute('aria-label'),
    ).toContain('Download on the App Store')
    expect(
      page.querySelector('a[href="/download?store=android"]')?.getAttribute('aria-label'),
    ).toContain('Get it on Google Play')
    expect(html).not.toContain(apk)
    expect(Array.from(page.links).some((link) => link.href === whatsappInvite)).toBe(true)
    expect(response.headers.get('Content-Security-Policy')).toContain("img-src 'self'")
  })

  it('redirects Android to Google Play even when an APK is configured', () => {
    const response = download('Android', {
      ...stores,
      ANDROID_APK_URL:
        'https://github.com/aazam-gh/Kouponlyappv3/releases/download/android-v1.0.2-25/Kouponly.apk',
    })
    expect(response.headers.get('Location')).toBe(stores.GOOGLE_PLAY_URL)
  })

  it('falls back to Google Play when the APK host is invalid', () => {
    const response = download('Android', {
      ...stores,
      ANDROID_APK_URL:
        'https://github.com/other/Kouponlyappv3/releases/download/android-v1.0.2-25/Kouponly.apk',
    })
    expect(response.headers.get('Location')).toBe(stores.GOOGLE_PLAY_URL)
  })

  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', stores.APP_STORE_URL],
    ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', stores.APP_STORE_URL],
    ['Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)', stores.APP_STORE_URL],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 9)', stores.GOOGLE_PLAY_URL],
    ['Mozilla/5.0 (Linux; Android 14) Instagram', stores.GOOGLE_PLAY_URL],
  ])('redirects %s to the correct store', (agent, location) => {
    const response = download(agent)
    expect(response.status).toBe(302)
    expect(response.headers.get('Location')).toBe(location)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('Vary')).toBe('User-Agent')
  })

  it.each([
    '',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',
    'Googlebot',
  ])('shows store choices for unidentified or desktop agents: %s', async (agent) => {
    const response = download(agent)
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(response.headers.has('Location')).toBe(false)
    expect(html).toContain('/download?store=ios')
    expect(html).toContain('/download?store=android')
  })

  it.each(['iPhone', 'Android', 'Desktop'])(
    'shows a useful pre-launch page for %s',
    async (agent) => {
      const response = download(agent, unavailable)
      const html = await response.text()
      const page = new DOMParser().parseFromString(html, 'text/html')
      expect(response.status).toBe(200)
      expect(html).toContain('Store links are currently unavailable')
      expect(html).toContain('href="/waitlist"')
      expect(Array.from(page.links).some((link) => link.href === whatsappInvite)).toBe(
        true,
      )
      expect(html).not.toContain('kouponly://')
      expect(html).not.toContain('Download for Android (APK)')
      expect(response.headers.get('Cache-Control')).toBe('no-store')
    },
  )

  it.each([
    ['iPhone', { ...stores, APP_STORE_URL: '' }, stores.GOOGLE_PLAY_URL],
    ['Android', { ...stores, GOOGLE_PLAY_URL: '' }, stores.APP_STORE_URL],
  ])(
    'does not send %s to the other platform when only one store launches',
    async (agent, env, availableLink) => {
      const response = download(agent, env)
      expect(response.status).toBe(200)
      expect(response.headers.has('Location')).toBe(false)
      expect(await response.text()).toContain(
        availableLink === stores.APP_STORE_URL
          ? '/download?store=ios'
          : '/download?store=android',
      )
    },
  )

  it.each([
    'javascript:alert(1)',
    'https://apps.apple.com.evil.example/app/id6804283601',
    'https://evil.example/app/id6804283601',
    'https://apps.apple.com/app/id6804283601" onclick="alert(1)',
    'https://apps.apple.com/app/id6804283601?next=https://evil.example',
  ])('rejects unsafe or noncanonical Apple configuration: %s', async (url) => {
    const response = download('iPhone', { ...unavailable, APP_STORE_URL: url })
    expect(response.status).toBe(200)
    expect(await response.text()).not.toContain(url)
  })

  it.each([
    'http://play.google.com/store/apps/details?id=com.kouponly.app',
    'https://play.google.com.evil.example/store/apps/details?id=com.kouponly.app',
    'https://play.google.com/store/apps/details?id=com.kouponly.app&next=evil',
  ])('rejects unsafe or noncanonical Google configuration: %s', (url) => {
    expect(download('Android', { ...unavailable, GOOGLE_PLAY_URL: url }).status).toBe(200)
  })

  it('accepts a canonical localized Apple listing with its app name', () => {
    const url = 'https://apps.apple.com/in/app/kouponly/id6804283601'
    expect(
      download('iPhone', { ...stores, APP_STORE_URL: url }).headers.get('Location'),
    ).toBe(url)
  })

  it.each([
    ['iPhone', stores, 302],
    ['Desktop', stores, 200],
    ['Android', unavailable, 200],
  ] as const)('supports bodyless HEAD requests for %s', async (agent, env, status) => {
    const response = download(agent, env, 'HEAD')
    expect(response.status).toBe(status)
    expect(await response.text()).toBe('')
  })

  it('rejects unsupported methods', () => {
    const response = download('iPhone', stores, 'POST')
    expect(response.status).toBe(405)
    expect(response.headers.get('Allow')).toBe('GET, HEAD')
  })

  it('lets desktop visitors choose either approved store', () => {
    expect(
      download('Desktop', stores, 'GET', '/download?store=ios').headers.get('Location'),
    ).toBe(stores.APP_STORE_URL)
    expect(
      download('Desktop', stores, 'GET', '/download?store=android').headers.get(
        'Location',
      ),
    ).toBe(stores.GOOGLE_PLAY_URL)
  })
  it('ignores caller-supplied redirect destinations', () => {
    expect(
      download('iPhone', stores, 'GET', '/download?url=https://evil.example').headers.get(
        'Location',
      ),
    ).toBe(stores.APP_STORE_URL)
  })
})
