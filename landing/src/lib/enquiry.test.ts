import { describe, expect, it } from 'vitest'
import { emailContent, parseEnquiry } from './enquiry'

const vendor = {
  kind: 'vendor',
  name: 'QA Example',
  email: 'qa@example.invalid',
  business: 'Test cafe',
  phone: '+91 9876543210',
  city: 'Kochi',
  category: 'Other',
}
describe('vendor application validation', () => {
  it('accepts the simplified form without category or optional message', () => {
    const simplified = parseEnquiry({ ...vendor, category: undefined })
    expect(simplified).not.toBeNull()
    expect(emailContent(simplified!).text).not.toContain('Category:')
    // Older clients can still send their optional category.
    const data = parseEnquiry(vendor)
    expect(data).not.toBeNull()
    expect(emailContent(data!).text).toContain('Category: Other')
  })
  it.each(['', 'invalid', '123', '1234567890123456'])(
    'rejects invalid phone %s',
    (phone) => {
      expect(parseEnquiry({ ...vendor, phone })).toBeNull()
    },
  )
  it('requires a message for general enquiries', () => {
    expect(
      parseEnquiry({ kind: 'general', name: vendor.name, email: vendor.email }),
    ).toBeNull()
  })
  it('accepts a complete ambassador application and formats the email', () => {
    const data = parseEnquiry({
      kind: 'ambassador',
      name: vendor.name,
      email: vendor.email,
      campus: 'Test university',
      city: 'Kochi',
      message: 'I want to help my campus.',
    })
    expect(data).not.toBeNull()
    expect(emailContent(data!).subject).toBe('New Kouponly Campus Ambassador application')
    expect(emailContent(data!).text).toContain('College or university: Test university')
  })
  it('rejects an ambassador application with no campus', () => {
    expect(
      parseEnquiry({
        kind: 'ambassador',
        name: vendor.name,
        email: vendor.email,
        city: 'Kochi',
        message: 'Test',
      }),
    ).toBeNull()
  })
})

describe('conversion classification', () => {
  it('distinguishes vendor, ambassador and general submissions', async () => {
    const { submissionEvent } = await import('./enquiry')
    expect(submissionEvent('vendor')).toBe('vendor_submitted')
    expect(submissionEvent('ambassador')).toBe('ambassador_submitted')
    expect(submissionEvent('general')).toBe('enquiry_submitted')
  })
  it('allows known public paths only, not query strings or personal data', async () => {
    const { conversionPage } = await import('./enquiry')
    expect(conversionPage('/students/')).toBe('/students')
    expect(conversionPage('/')).toBe('/')
    expect(conversionPage('/students?email=person@example.invalid')).toBeUndefined()
    expect(conversionPage('/admin')).toBeUndefined()
  })
})
