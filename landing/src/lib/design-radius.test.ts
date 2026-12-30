import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import postcss, { type Rule } from 'postcss'
import { describe, expect, it } from 'vitest'

const styles = [
  'lifestyle',
  'peekabox-layout',
  'desktop-premium',
  'homepage-motion',
  'desktop-buttons',
  'site-refinements',
  'events',
]
const read = (file: string) => readFileSync(resolve('src', file + '.css'), 'utf8')

describe('public website rectangle corner standard', () => {
  it('defines exactly one 22px rectangle token', () => {
    const definitions = styles.flatMap((file) => {
      const values: string[] = []
      postcss.parse(read(file)).walkDecls('--kp-rect-radius', (decl) => {
        values.push(decl.value)
      })
      return values
    })
    expect(definitions).toEqual(['22px'])
  })

  it.each(styles)('%s does not introduce independent rectangle radius values', (file) => {
    const violations: string[] = []
    const exceptions = /pb-phone|kp-phone|kp-product-screen|pb-stores|pb-menu-icon/
    postcss.parse(read(file)).walkDecls('border-radius', (decl) => {
      const selector = (decl.parent as Rule).selector ?? ''
      const value = decl.value
      // Only physical device frames, store artwork and menu glyphs have their
      // own fixed radii. 999px and 50% are reserved for pills and circles.
      if (/\d+px/.test(value) && value !== '999px' && !exceptions.test(selector)) {
        violations.push(selector + ': ' + value)
      }
    })
    expect(violations).toEqual([])
  })

  it.each(styles)(
    '%s has no competing corner geometry or legacy radius tokens',
    (file) => {
      const violations: string[] = []
      postcss.parse(read(file)).walkDecls((decl) => {
        if (
          /^--kp-radius-(panel|control|large)$/.test(decl.prop) &&
          decl.value !== 'var(--kp-rect-radius)'
        ) {
          violations.push(decl.prop + ': ' + decl.value)
        }
        if (decl.prop === 'corner-shape' && decl.value === 'squircle') {
          violations.push(decl.prop + ': ' + decl.value)
        }
      })
      expect(violations).toEqual([])
    },
  )
})
