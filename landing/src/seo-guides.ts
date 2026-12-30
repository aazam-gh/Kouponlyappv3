type Guide = {
  title: string
  description: string
  heading: string
  label: string
  audience: 'student' | 'business'
  intro: string
  sections: readonly {
    heading: string
    paragraphs: readonly string[]
    points?: readonly string[]
  }[]
  questions: readonly (readonly [string, string])[]
  related: readonly string[]
  photo?: { name: 'app' | 'friends'; alt: string; caption: string }
}

export const seoGuides = {
  '/student-discounts': {
    title: 'Student Discounts in India | Kouponly',
    description:
      'Discover student discounts on food, cafés, fitness and lifestyle in India. Learn how to find and redeem student offers in the Kouponly app.',
    heading: 'Student discounts in India.',
    label: 'Student discounts',
    audience: 'student',
    intro:
      'Make your student budget go further, from lunch between lectures to the weekend. Kouponly helps you find offers from participating businesses and redeem them in the app.',
    sections: [
      {
        heading: 'Find offers for everyday student life',
        paragraphs: [
          'Start with the things you already spend on: food, coffee, fitness and everyday experiences. Browse by category or look for nearby businesses in the app instead of searching through scattered promo codes.',
        ],
      },
      {
        heading: 'How to use Kouponly',
        paragraphs: [
          'Download the app and follow the account and student verification instructions. You can browse available offers, check their conditions and save the ones you want to use later.',
        ],
        points: [
          'Check the participating branch, eligible items and any time restrictions.',
          'Open the offer before paying and follow the redemption instructions.',
          'Show the confirmation to staff at checkout.',
        ],
      },
      {
        heading: 'Where can I find deals?',
        paragraphs: [
          'Kouponly is built for India. Our early community and participating businesses are concentrated in Kochi, Kerala. Check the app for current coverage in your area.',
        ],
      },
    ],
    questions: [
      [
        'Who can use student discounts?',
        'Eligibility depends on the current app verification requirements and individual offer terms. Complete the account verification process before redeeming.',
      ],
      [
        'Where can I see discount amounts?',
        'Open Kouponly to view current offers, participating branches and redemption conditions.',
      ],
    ],
    related: [
      '/student-discounts-kochi',
      '/student-food-discounts',
      '/student-gym-discounts',
    ],
  },
  '/student-discounts-kochi': {
    title: 'Student Discounts in Kochi, Kerala | Kouponly',
    description:
      'Explore student offers in Kochi and Kakkanad. Discover participating food, café, fitness and lifestyle businesses in the Kouponly app.',
    heading: 'Student discounts in Kochi.',
    label: 'Kochi student offers',
    audience: 'student',
    intro:
      'From lunch around Kakkanad to a catch-up with friends after class, discover student offers at participating Kochi businesses. Find the latest locations and eligible offers inside Kouponly.',
    photo: {
      name: 'app',
      alt: 'Students showing Kouponly on their phones at the first Kochi community event',
      caption: 'Our first community event in Kochi, December 2026.',
    },
    sections: [
      {
        heading: 'Explore the area around your campus',
        paragraphs: [
          'Use the Explore map to look for participating businesses near where you study, live or meet friends. Check the location before travelling, especially when an offer is limited to one branch.',
        ],
      },
      {
        heading: 'A local student community',
        paragraphs: [
          'Kouponly held its first community event at ViiBee The Cafe in Kochi. Our aim is to connect students with businesses and experiences in the places they actually spend time.',
        ],
      },
      {
        heading: 'Plan your next outing',
        paragraphs: [
          'Look for restaurant and café offers when you are deciding where to eat, or explore fitness and lifestyle categories for regular expenses. Save an offer before heading out and read the current terms in the app.',
        ],
      },
    ],
    questions: [
      [
        'Are offers available in Kakkanad?',
        'Kakkanad is part of our early Kochi focus. Use the location and offer details in the app to confirm participating branches.',
      ],
      [
        'Does every branch of a partner have the same offer?',
        'Not necessarily. Always check the specific location, validity and conditions in the app.',
      ],
    ],
    related: ['/student-discounts', '/student-food-discounts', '/student-gym-discounts'],
  },
  '/student-food-discounts': {
    title: 'Student Restaurant & Café Discounts in India | Kouponly',
    description:
      'Find student food and café discounts with Kouponly. Learn how to check restaurant offers, eligible items and redeem at participating branches.',
    heading: 'Student food and café discounts.',
    label: 'Food & café offers',
    audience: 'student',
    intro:
      'Coffee after class, a quick lunch or dinner with friends: discover student offers at participating restaurants, cafés and food spots through Kouponly.',
    sections: [
      {
        heading: 'Choose a place before you order',
        paragraphs: [
          'The food and café categories help you discover businesses for different occasions. Compare their current offers in the app, rather than assuming a discount applies to everything on the menu.',
        ],
      },
      {
        heading: 'Understand restaurant offers',
        paragraphs: [
          'An offer may apply to a particular item, a portion of the bill or a specific time window. Check whether it applies to dine-in or takeaway, any minimum spend and the eligible branch.',
        ],
        points: [
          'Read the offer conditions before placing an order.',
          'Check whether other promotions can be combined.',
          'Follow the in-store redemption steps before settling the bill.',
        ],
      },
      {
        heading: 'Explore local food spots in Kochi',
        paragraphs: [
          'Kouponly’s partner community includes restaurants and cafés such as Hoy Punjab, ViiBee The Cafe and Chai Sutta Bar. Current participating locations and offers are listed in the app.',
        ],
      },
    ],
    questions: [
      [
        'Can I use the same offer every visit?',
        'Redemption limits vary by offer. The app shows the current availability and applicable conditions.',
      ],
      [
        'Can I see the menu and offer before visiting?',
        'Use the offer and business details in Kouponly, and check the restaurant directly for its current menu if needed.',
      ],
    ],
    related: ['/student-discounts-kochi', '/student-discounts', '/student-gym-discounts'],
  },
  '/student-gym-discounts': {
    title: 'Student Gym & Fitness Discounts in India | Kouponly',
    description:
      'Discover student fitness and gym offers in Kouponly. Compare participating gym locations, membership conditions and student eligibility.',
    heading: 'Student gym and fitness discounts.',
    label: 'Gym & fitness offers',
    audience: 'student',
    intro:
      'Find fitness offers that fit your student schedule and budget. Kouponly helps you discover participating gyms and fitness businesses through the app.',
    sections: [
      {
        heading: 'Compare more than the price',
        paragraphs: [
          'When considering a gym, look at commute time, opening hours, facilities and the membership duration. A convenient location matters just as much as a discount when you have classes and exams.',
        ],
      },
      {
        heading: 'Check the membership conditions',
        paragraphs: [
          'Before committing, confirm whether the offer applies to a joining fee, a membership package or a particular service. Ask the business about the final total, inclusions and cancellation terms.',
        ],
        points: [
          'Check the eligible branch and membership period.',
          'Ask whether additional fees apply.',
          'Redeem through the app according to the offer instructions.',
        ],
      },
      {
        heading: 'Find local fitness partners',
        paragraphs: [
          'Kouponly’s partner showcase includes Combat Fitness, Ozone Gym and Trexx Fitness. Use the app to discover current fitness offers and participating locations.',
        ],
      },
    ],
    questions: [
      [
        'Are student offers valid at all gyms?',
        'No. Offers apply only to participating businesses and the locations specified in the app.',
      ],
      [
        'Can I get a discount on an existing membership?',
        'That depends on the offer. Confirm eligibility and conditions before renewing or purchasing a membership.',
      ],
    ],
    related: [
      '/student-discounts',
      '/student-discounts-kochi',
      '/student-food-discounts',
    ],
  },
  '/student-marketing': {
    title: 'Student Marketing in India | Reach College Students | Kouponly',
    description:
      'Reach college and university students in India through Kouponly. Learn how student offers help businesses introduce their brand to a student audience.',
    heading: 'Reach students across India.',
    label: 'Student marketing',
    audience: 'business',
    intro:
      'Kouponly connects businesses with students looking for places to eat, shop, explore and spend their time. Start by creating an offer that gives students a reason to discover your business.',
    photo: {
      name: 'friends',
      alt: 'Students meeting at a Kouponly community event at ViiBee The Cafe',
      caption: 'Students at our first Kouponly community event in Kochi.',
    },
    sections: [
      {
        heading: 'Get in front of students when they are exploring',
        paragraphs: [
          'A student offer gives your business a presence in the app where students can browse businesses by category and location. It is a practical starting point for restaurants, cafés, gyms, beauty businesses and other student-relevant brands.',
        ],
      },
      {
        heading: 'Start with a clear reason to visit',
        paragraphs: [
          'A straightforward, meaningful student offer is easier to understand and communicate than a complicated promotion. Define the value, participating branches and conditions so both your team and students know how redemption works.',
        ],
      },
      {
        heading: 'Build a relationship beyond a listing',
        paragraphs: [
          'Kouponly is developing creative campaigns and additional opportunities for students. These are not currently available as standard services; contact the team if you want to discuss future collaborations.',
        ],
      },
    ],
    questions: [
      [
        'What types of businesses can apply?',
        'Any business can apply. Our team will discuss whether the offer is suitable for the student audience.',
      ],
      [
        'How do I become a Kouponly partner?',
        'Submit your details on the For Businesses page. The team will contact you about the next steps.',
      ],
    ],
    related: ['/student-offers-for-businesses', '/student-discounts-kochi'],
  },
  '/student-offers-for-businesses': {
    title: 'Create Student Offers for Your Business | Kouponly',
    description:
      'A practical guide for businesses creating student discounts in India. Plan clear offer terms, participating branches and redemption with Kouponly.',
    heading: 'Create better student offers.',
    label: 'Student offers for businesses',
    audience: 'business',
    intro:
      'A good student offer is easy to understand, worthwhile for the student and straightforward for your staff to honour. Here is what to prepare before listing your business on Kouponly.',
    sections: [
      {
        heading: 'Choose an offer that suits your business',
        paragraphs: [
          'Consider a percentage discount, an eligible complimentary item or another benefit that fits your products and operations. Make the offer relevant to students, and set conditions your business can consistently honour.',
        ],
      },
      {
        heading: 'Make the terms clear',
        paragraphs: [
          'Specify which items and branches are included, when the offer can be redeemed and any minimum purchase or other limitations. Ambiguous conditions create avoidable friction at checkout.',
        ],
        points: [
          'Name the participating branch or branches.',
          'Explain eligible products and services.',
          'Set clear redemption conditions and communicate them to staff.',
        ],
      },
      {
        heading: 'Prepare your team for onboarding',
        paragraphs: [
          'Collect the name and contact details of the business, its city and the proposed offer. Apply through Kouponly; our team will be in touch to discuss onboarding and the details of your listing.',
        ],
      },
    ],
    questions: [
      [
        'Can I list a public offer?',
        'Public offers are welcome, but we encourage businesses to create something better for Kouponly students.',
      ],
      [
        'Can I apply if I have not decided on an offer yet?',
        'Yes. Submit your business details and discuss your proposed student offer with our team.',
      ],
    ],
    related: ['/student-marketing', '/student-discounts'],
  },
} as const satisfies Record<string, Guide>

export type GuidePath = keyof typeof seoGuides
export function isGuidePath(path: string): path is GuidePath {
  return Object.hasOwn(seoGuides, path)
}

export function getGuide(path: GuidePath): Guide {
  return seoGuides[path]
}
export const guidePaths = Object.keys(seoGuides) as GuidePath[]

export const guideMetadata = Object.fromEntries(
  guidePaths.map((path) => [
    path,
    { title: seoGuides[path].title, description: seoGuides[path].description },
  ]),
) as Record<GuidePath, Pick<Guide, 'title' | 'description'>>
