import { ChevronDown, Tag } from 'lucide-react'
import type { EmbeddedOffer, VendorLocation } from '@/queries'

const offerDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
  timeZoneName: 'short',
})

function discountLabel({ discountType, discountValue, currency }: EmbeddedOffer) {
  const amount = !currency || currency === 'INR' ? `₹${discountValue}` : `${currency} ${discountValue}`

  switch (discountType) {
    case 'free': return 'Free eligible item'
    case 'buy1get1': return 'Buy 1, get 1'
    case 'combo':
    case 'fixed_price': return discountValue == null ? 'Price not set' : `${amount} offer price`
    case 'percentage': return discountValue == null ? 'Discount not set' : `${discountValue}% off`
    case 'amount': return discountValue == null ? 'Discount not set' : `${amount} off`
  }
}

export function VendorOffersList({ offers, locations = [] }: { offers: EmbeddedOffer[]; locations?: VendorLocation[] }) {
  return (
    <section className="max-w-5xl space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-gray-950">Your offers</h2>
        <p className="text-sm tabular-nums text-muted-foreground">
          {offers.length} {offers.length === 1 ? 'offer' : 'offers'}
        </p>
      </div>

      {offers.length === 0 && (
        <div className="rounded-xl border border-dashed bg-white px-5 py-10 text-center text-sm text-muted-foreground shadow-sm">
          No offers have been added for this vendor.
        </div>
      )}

      {offers.map((offer, index) => {
        const title = offer.titleEn?.trim() || 'Untitled offer'
        const branches = offer.branchIds?.map(id => {
          const branch = locations.find(location => location.id === id)
          return branch?.name || branch?.address || 'Unknown branch'
        })
        const start = Date.parse(offer.startsAt ?? '')
        const end = Date.parse(offer.endsAt ?? '')
        const hasStart = Number.isFinite(start)
        const hasEnd = Number.isFinite(end)
        const enabled = offer.active !== false

        return (
          <article key={offer.id || index} className="overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-950 shadow-sm [overflow-wrap:anywhere]">
            <div className="grid gap-4 px-4 py-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-start sm:gap-6 sm:px-6 sm:py-6">
              <div className="flex min-h-14 items-center gap-3 justify-self-start rounded-lg bg-gray-100 px-4 py-3 text-xl leading-tight font-semibold text-gray-900 sm:min-h-20 sm:w-full">
                <Tag aria-hidden="true" className="size-4 shrink-0 text-gray-600" />
                <span>{discountLabel(offer)}</span>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h3 className="text-xl leading-tight font-semibold tracking-tight">{title}</h3>
                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800">
                    {enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                {offer.descriptionEn?.trim() && (
                  <p className="mt-2 max-w-prose text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">{offer.descriptionEn}</p>
                )}
              </div>
            </div>

            <dl className="grid gap-x-5 gap-y-3 border-t border-gray-200 bg-gray-50/60 px-4 py-4 text-sm sm:grid-cols-3 sm:px-6">
              <div>
                <dt className="text-muted-foreground">Branches</dt>
                <dd className="mt-0.5 font-medium">{branches?.length ? branches.join(', ') : 'All branches'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Validity</dt>
                <dd className="mt-0.5 font-medium">
                  {!offer.startsAt && !offer.endsAt && 'No date limits'}
                  {hasStart && <div>From <time dateTime={offer.startsAt}>{offerDate.format(start)}</time></div>}
                  {hasEnd && <div>Until <time dateTime={offer.endsAt}>{offerDate.format(end)}</time></div>}
                  {((offer.startsAt && !hasStart) || (offer.endsAt && !hasEnd)) && <div>Some dates unavailable</div>}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Redemption limit</dt>
                <dd className="mt-0.5 font-medium">{offer.redemptionLimit ?? 'Unlimited'}</dd>
              </div>
            </dl>

            <details className="group border-t border-gray-200">
              <summary aria-label={`Offer details for ${title}`} className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gray-500 sm:px-6 [&::-webkit-details-marker]:hidden">
                Offer details
                <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
              </summary>
              <dl className="grid gap-4 border-t border-gray-100 px-4 py-4 text-sm sm:px-6">
                <div>
                  <dt className="font-medium">App badge text</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-muted-foreground">{offer.badgeLabel?.trim() || 'Uses the discount text'}</dd>
                </div>
                <div>
                  <dt className="font-medium">Terms and conditions</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-muted-foreground">{offer.termsEn?.trim() || 'None specified'}</dd>
                </div>
                <div>
                  <dt className="font-medium">How to redeem</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-muted-foreground">{offer.redemptionInstructionsEn?.trim() || 'None specified'}</dd>
                </div>
              </dl>
            </details>
          </article>
        )
      })}
    </section>
  )
}
