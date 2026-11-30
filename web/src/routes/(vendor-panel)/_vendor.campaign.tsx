import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { vendorQueryOptions } from '@/queries'
import { useAuth } from '@/auth'
import { Loader2 } from 'lucide-react'
import { VendorOffersList } from '@/components/vendor-offers-list'

export const Route = createFileRoute('/(vendor-panel)/_vendor/campaign')({
  component: VendorCampaign,
})

function VendorCampaign() {
  const { user } = useAuth()
  const vendorId = user?.uid || ''

  const { data: vendor, isLoading } = useQuery(vendorQueryOptions(vendorId))
  const offers = vendor?.offers || []

  if (isLoading) {
    return <div className="flex justify-center items-center h-64"><Loader2 className="animate-spin" /></div>
  }

  return (
    <div className="p-6">
      <VendorOffersList offers={offers} locations={vendor?.locations} />
    </div>
  )
}
