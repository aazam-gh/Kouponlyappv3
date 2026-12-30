import { track } from './lib/enquiry'
import { publishedEvents, isUpcoming, eventDate } from './events'
import { whatsappCommunity } from './community-link'
import './experience-world.css'

const paths = [
  {
    title: 'Events & meetups',
    description: 'Find a reason to get together with other students.',
    image: '/lifestyle/community/friends-1280.webp',
    alt: 'Students together at the first Kouponly community meetup in Kochi',
    href: '/events',
    action: 'Explore events',
  },
  {
    title: 'Workshops & skills',
    description: 'Explore ways to learn, practise and make something new.',
    image: '/lifestyle/workshop.webp',
    alt: 'Illustration of students learning a printmaking skill in a workshop',
    href: '/workshops',
    action: 'Explore workshops',
  },
  {
    title: 'Create with brands',
    description: 'Express your interest in creating content for brand campaigns.',
    image: '/lifestyle/day-create.webp',
    alt: 'Illustration of a student filming creative content',
    href: '/ugc-marketing#creators',
    action: 'Explore creator opportunities',
  },
] as const

export function ReferenceHome() {
  const upcoming = publishedEvents.filter((event) => isUpcoming(event)).slice(0, 3)
  return (
    <div className="kw-world">
      <section className="kw-hero" aria-labelledby="kw-hero-title" id="hero">
        <div className="kw-hero-copy">
          <p className="kw-kicker">Kouponly for student life</p>
          <h1 id="kw-hero-title">
            Live your student life <span>to the fullest.</span>
          </h1>
          <p className="kw-hero-description">
            Find experiences, meet your community and build new skills. Discover more ways
            to make college life yours.
          </p>
          <div className="kw-actions">
            <a className="kw-button kw-button-lime" href="#discover">
              Explore experiences <span aria-hidden="true">↘</span>
            </a>
            <a className="kw-hero-link" href="/brands">
              For brands <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
        <figure className="kw-hero-image">
          <img
            src="/lifestyle/campus-1120.avif"
            srcSet="/lifestyle/campus-640.avif 640w, /lifestyle/campus-1120.avif 1120w"
            sizes="(max-width: 800px) 100vw, 53vw"
            alt="Illustrative scene of students spending time together on campus"
            width="1120"
            height="840"
            fetchPriority="high"
          />
        </figure>
      </section>

      <section className="kw-section" id="discover" aria-labelledby="kw-discover-title">
        <div className="kw-section-heading">
          <div>
            <p className="kw-kicker">Discover</p>
            <h2 id="kw-discover-title">Find your next experience.</h2>
          </div>
          <p>
            Meet people, learn something or share your creativity. Choose a path to
            explore.
          </p>
        </div>
        <div className="kw-path-grid">
          {paths.map((path) => (
            <a className="kw-path" href={path.href} key={path.title}>
              <div className="kw-path-image">
                <img
                  src={path.image}
                  alt={path.alt}
                  width="740"
                  height="490"
                  loading="lazy"
                />
              </div>
              <div className="kw-path-copy">
                <h3>{path.title}</h3>
                <p>{path.description}</p>
                <span className="kw-path-action">
                  {path.action} <span aria-hidden="true">↗</span>
                </span>
              </div>
            </a>
          ))}
        </div>
        {upcoming.length > 0 && (
          <div className="kw-upcoming">
            <h3>Coming up</h3>
            {upcoming.map((event) => (
              <a href="/events" key={event.id}>
                {event.title} · {eventDate(event)} · {event.city}
              </a>
            ))}
          </div>
        )}
        <div className="kw-discover-extra">
          <span>Looking for local offers?</span>
          <a href="/download" onClick={() => track('download_click')}>
            Explore offers in the app <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>

      <section
        className="kw-community"
        id="community"
        aria-labelledby="kw-community-title"
      >
        <div className="kw-community-photo">
          <img
            src="/lifestyle/community/friends-1280.webp"
            alt="Students at the first Kouponly community meetup in Kochi"
            width="1280"
            height="720"
            loading="lazy"
          />
        </div>
        <div className="kw-community-copy">
          <p className="kw-kicker">The Kouponly community</p>
          <h2 id="kw-community-title">A place to find your people.</h2>
          <p>
            Our first Kochi meetup brought students together at ViiBee The Cafe for
            activities and conversations about student life.
          </p>
          <div className="kw-actions">
            <a className="kw-button kw-button-dark" href="/community">
              See the community story <span aria-hidden="true">↗</span>
            </a>
            <a
              className="kw-text-link"
              href={whatsappCommunity}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track('whatsapp_click')}
            >
              Join WhatsApp <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>

      <section className="kw-brand-band" id="for-brands" aria-labelledby="kw-brand-title">
        <div>
          <p className="kw-kicker">For brands & venues</p>
          <h2 id="kw-brand-title">Bring your brand into student life.</h2>
          <p>
            Explore ways to host student experiences, brief creators and introduce your
            brand to the Kouponly community.
          </p>
          <a
            className="kw-button kw-button-lime"
            href="/brands"
            onClick={() => track('vendor_apply_click')}
          >
            Explore partnerships <span aria-hidden="true">↗</span>
          </a>
        </div>
        <img
          src="/lifestyle/partner-hero.webp"
          alt="Illustrative brand partnership scene"
          width="740"
          height="490"
          loading="lazy"
        />
      </section>
    </div>
  )
}
