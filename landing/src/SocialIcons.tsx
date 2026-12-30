import { whatsappCommunity } from './community-link'
import { track } from './lib/enquiry'

export const instagramUrl = 'https://www.instagram.com/kouponly/'
export const linkedinUrl = 'https://www.linkedin.com/company/kouponly'

export function SocialIcons() {
  return (
    <div className="kp-social-icons" aria-label="Kouponly social channels">
      <a
        href={instagramUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Instagram"
        onClick={() => track('instagram_main_click')}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      </a>
      <a
        href={linkedinUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="LinkedIn"
        onClick={() => track('linkedin_click')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <path d="M5.2 8.5h3.1v10.3H5.2zM6.75 4.3a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM10.5 8.5h3v1.4a3.7 3.7 0 0 1 3.3-1.7c3.3 0 3.9 2.1 3.9 4.8v5.8h-3.1v-5.2c0-1.3-.1-2.5-1.8-2.5s-2.1 1.3-2.1 2.4v5.3h-3.2z" />
        </svg>
      </a>
      <a
        href={whatsappCommunity}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Join the WhatsApp community"
        onClick={() => track('whatsapp_click')}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        >
          <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z" />
          <path
            fill="currentColor"
            stroke="none"
            d="M8.3 7.2c.4-.4 1-.4 1.3.1l1.1 2.4c.2.4-.1.8-.7 1.4 1 1.7 2 2.6 3.6 3.3.5-.6.9-1.3 1.4-1.1l2.5 1.2c.4.2.3.6.2 1-.3 1.2-1.1 1.8-2.3 1.8-3.7-.1-8.7-4.6-8.7-8.2 0-.7.6-1.5 1.6-1.9Z"
          />
        </svg>
      </a>
    </div>
  )
}
