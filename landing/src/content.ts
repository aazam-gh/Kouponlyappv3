export type Founder = {
  id: 'neil' | 'aazam'
  name: string
  fullName: string
  role: string
  linkedin: string
}

export const founders: Founder[] = [
  {
    id: 'neil',
    name: 'Neil Pillard',
    fullName: 'Neil Jose Pillard',
    role: 'Founder & CEO',
    linkedin: 'https://www.linkedin.com/in/neilpillard',
  },
  {
    id: 'aazam',
    name: 'Aazam Thakur',
    fullName: 'Aazam Thakur',
    role: 'Co-founder & CTO',
    linkedin: 'https://www.linkedin.com/in/aazam-ln',
  },
]
