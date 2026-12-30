import { guideMetadata, getGuide, isGuidePath } from './seo-guides'

export const lifestyleMetadata = {
  ...guideMetadata,
  '/': {
    title: 'Kouponly | Student Experiences & Community in India',
    description:
      'Discover student events, community, creative opportunities and local offers with Kouponly. Explore partnerships for brands and venues.',
  },
  '/students': {
    title: 'Student Experiences & Opportunities | Kouponly',
    description:
      'Explore student events, workshops, creator opportunities, campus leadership and local offers with Kouponly.',
  },
  '/brands': {
    title: 'Brand & Venue Partnerships | Kouponly',
    description:
      'Explore student events, creator campaigns and community distribution partnerships with Kouponly in India.',
  },
  '/workshops': {
    title: 'Student Workshops & Skills | Kouponly',
    description:
      'Explore student learning opportunities and hear about confirmed Kouponly workshops.',
  },
  '/ugc-marketing': {
    title: 'Student Creators & Brand Campaigns | Kouponly',
    description:
      'Connect with Kouponly about student-created brand content and creator opportunities.',
  },
  '/events': {
    title: 'Upcoming Student Events in India | Kouponly',
    description:
      'Discover upcoming Kouponly student events, community meetups and RSVP for confirmed event listings.',
  },
  '/community': {
    title: 'Student Community & Campus Events India | Kouponly',
    description:
      'Join the Kouponly student community on WhatsApp and Instagram. Explore our first community event in Kochi and stay updated on student opportunities.',
  },
  '/careers': {
    title: 'Student Ambassador Opportunities India | Kouponly',
    description:
      'Apply to become a Kouponly Campus Ambassador in India. Help grow your campus community and build experience in outreach, leadership and events.',
  },
  '/founders': {
    title: 'Kouponly Founders | Neil Jose Pillard & Aazam Thakur',
    description:
      'Meet Neil Jose Pillard and Aazam Thakur, the founders building Kouponly to help students in India save, earn and grow.',
  },
  '/contact': {
    title: 'Contact Kouponly | Enquiries & Partnerships',
    description:
      'Get in touch with Kouponly about student discounts, business partnerships, feedback or general enquiries. Contact our team in India.',
  },
  '/support': {
    title: 'Kouponly Support | Student & Business Help',
    description:
      'Get help with Kouponly accounts, student verification, offers and business enquiries.',
  },
  '/privacy': {
    title: 'Privacy Policy | Kouponly',
    description:
      'Read Kouponly’s privacy policy and learn how personal information is handled.',
  },
  '/terms': {
    title: 'Terms and Conditions | Kouponly',
    description: 'Read the terms and conditions for using Kouponly.',
  },
  '/delete-account': {
    title: 'Delete Your Kouponly Account',
    description: 'Find out how to request deletion of your Kouponly account and data.',
  },
  '/waitlist': {
    title: 'Kouponly Launch Updates',
    description: 'Register for Kouponly launch updates and future opportunities.',
  },
  '/investment': {
    title: 'Kouponly | Indian Student Technology Startup & Investor Enquiries',
    description:
      'Explore Kouponly’s student technology platform, early traction, market opportunity and founders. Contact our team in Kochi, India for investor enquiries.',
  },
  '/admin': { title: 'Kouponly Admin', description: 'Kouponly administration portal.' },
  '/404': {
    title: 'Page Not Found | Kouponly',
    description: 'This page could not be found.',
  },
} as const
export type PagePath = keyof typeof lifestyleMetadata
export const noIndexPaths: PagePath[] = ['/waitlist', '/admin', '/404']
export const redirects: Record<string, string> = {
  '/investors': '/investment',
  '/for-businesses': '/brands',
  '/blog': '/community',
  '/team': '/founders',
  '/partner-with-us': '/brands#apply',
}
export function canonicalPage(pathname: string): PagePath {
  const path = pathname.replace(/\/$/, '') || '/'
  const redirected = redirects[path]?.split('#')[0] || path
  return Object.hasOwn(lifestyleMetadata, redirected) ? (redirected as PagePath) : '/404'
}

const defaultSocial = {
  path: '/lifestyle/community/social.jpg',
  width: 1200,
  height: 630,
  alt: 'Students showing the Kouponly app at our first community event',
}
const socialImages: Partial<Record<PagePath, typeof defaultSocial>> = {
  '/students': {
    path: '/lifestyle/community/app-1280.webp',
    width: 1280,
    height: 720,
    alt: 'Students using the Kouponly app at the first community event in Kochi',
  },
  '/brands': {
    path: '/lifestyle/community/friends-1280.webp',
    width: 1280,
    height: 720,
    alt: 'Students connecting at the Kouponly community event at ViiBee The Cafe',
  },
  '/community': {
    path: '/lifestyle/community/app-1280.webp',
    width: 1280,
    height: 720,
    alt: 'Kouponly students sharing the app at our first community event',
  },
  '/careers': {
    path: '/lifestyle/community/friends-1280.webp',
    width: 1280,
    height: 720,
    alt: 'Students meeting at the Kouponly community event',
  },
}
export function socialMetadata(page: PagePath) {
  const photo = isGuidePath(page) ? getGuide(page).photo : undefined
  const image = photo
    ? {
        path: `/lifestyle/community/${photo.name}-1280.webp`,
        width: 1280,
        height: 720,
        alt: photo.alt,
      }
    : (socialImages[page] ?? defaultSocial)
  return { ...image, url: `https://kouponly.in${image.path}` }
}
export function pageStructuredData(
  page: PagePath,
  stores: { apple?: string; google?: string },
) {
  if (noIndexPaths.includes(page)) return null
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'WebPage',
      '@id': `https://kouponly.in${page}#webpage`,
      url: `https://kouponly.in${page}`,
      name: lifestyleMetadata[page].title,
      description: lifestyleMetadata[page].description,
      isPartOf: { '@id': 'https://kouponly.in/#website' },
      inLanguage: 'en-IN',
      about: { '@id': 'https://kouponly.in/#organization' },
    },
  ]
  const guide = isGuidePath(page) ? getGuide(page) : undefined
  if (page !== '/')
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://kouponly.in/' },
        ...(guide
          ? [
              {
                '@type': 'ListItem',
                position: 2,
                name: guide.audience === 'student' ? 'For Students' : 'For Businesses',
                item:
                  guide.audience === 'student'
                    ? 'https://kouponly.in/students'
                    : 'https://kouponly.in/brands',
              },
            ]
          : []),
        {
          '@type': 'ListItem',
          position: guide ? 3 : 2,
          name: guide?.label ?? lifestyleMetadata[page].title.split(' | ')[0],
          item: `https://kouponly.in${page}`,
        },
      ],
    })
  if ((page === '/' || page === '/students') && (stores.apple || stores.google))
    graph.push({
      '@type': 'MobileApplication',
      '@id': 'https://kouponly.in/#app',
      name: 'Kouponly',
      description:
        'Student app for discovering student discounts at participating businesses in India.',
      applicationCategory: 'LifestyleApplication',
      operatingSystem: [stores.apple ? 'iOS' : '', stores.google ? 'Android' : '']
        .filter(Boolean)
        .join(', '),
      downloadUrl: [stores.apple, stores.google].filter(Boolean),
      publisher: { '@id': 'https://kouponly.in/#organization' },
    })
  return { '@context': 'https://schema.org', '@graph': graph }
}
