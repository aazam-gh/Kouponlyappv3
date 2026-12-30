import { useState } from 'react'

const phrases = ['Save more', 'Earn more', 'Grow together', 'Live more']

function Band() {
  return phrases.map((phrase) => <span key={phrase}>{phrase}</span>)
}

export function BrandMarquee() {
  const [paused, setPaused] = useState(false)
  return (
    <div className="life-value-strip" data-motion-loop data-paused={paused}>
      <div className="life-wrap life-marquee-static">
        <Band />
      </div>
      <div className="life-marquee-viewport" aria-hidden="true">
        <div className="life-marquee-track">
          <div className="life-marquee-group">
            <Band />
          </div>
          <div className="life-marquee-group">
            <Band />
          </div>
        </div>
      </div>
      <button
        type="button"
        className="life-marquee-toggle"
        onClick={() => setPaused(!paused)}
        aria-label={paused ? 'Play brand marquee' : 'Pause brand marquee'}
      >
        {paused ? 'Play' : 'Pause'}
      </button>
    </div>
  )
}
