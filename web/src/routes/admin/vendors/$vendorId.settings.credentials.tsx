import { createFileRoute } from '@tanstack/react-router'
import { VendorCredentials } from '@/components/vendor-credentials'

export const Route = createFileRoute('/admin/vendors/$vendorId/settings/credentials')({
    component: VendorCredentialsSettings,
})

function VendorCredentialsSettings() {
    const { vendorId } = Route.useParams()
    return <div className="pt-6"><VendorCredentials key={vendorId} vendorId={vendorId} /></div>
}
