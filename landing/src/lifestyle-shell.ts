export const navigation = [
  { label: 'Home', href: '/' },
  { label: 'For Students', href: '/students' },
  { label: 'For Brands', href: '/brands' },
  { label: 'Events', href: '/events' },
  { label: 'Community', href: '/community' },
]

export const campusPhoto = {
  src: '/lifestyle/campus-768.avif',
  srcSet:
    '/lifestyle/campus-480.avif 480w, /lifestyle/campus-640.avif 640w, /lifestyle/campus-768.avif 768w, /lifestyle/campus-1120.avif 1120w',
  sizes:
    '(max-width: 600px) calc(85vw - 34px), (max-width: 760px) 476px, (max-width: 1400px) 44vw, 646px',
  alt: 'Four friends sharing iced drinks in a sunny campus café',
}

export const explorePhone = {
  src: '/lifestyle/product/explore-hero.webp',
  srcSet:
    '/lifestyle/product/explore-hero-small.webp 200w, /lifestyle/product/explore-hero.webp 280w',
  sizes:
    '(max-width: 600px) calc(29vw - 12px), (max-width: 760px) 162px, (max-width: 1400px) 15vw, 220px',
  alt: 'Kouponly app showing nearby places in Explore',
  width: 280,
  height: 609,
}
