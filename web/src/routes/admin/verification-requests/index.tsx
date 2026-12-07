import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { invokeAdminAction } from '@/lib/admin-actions'

export const Route = createFileRoute('/admin/verification-requests/')({
  component: VerificationRequests,
})

type VerificationRequest = {
  requestId: string
  firstName: string
  lastName: string
  email: string
  submittedAt: string
  idImageUrl: string | null
}

function VerificationRequests() {
  const [page, setPage] = useState(1)
  const [review, setReview] = useState<{ id: string; decision: 'approve' | 'reject' } | null>(null)
  const [reason, setReason] = useState('')
  const queryClient = useQueryClient()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['student-verification', page],
    queryFn: () => invokeAdminAction<{ requests: VerificationRequest[]; pageSize: number; total: number }>(
      'listPendingVerificationRequests', { page },
    ),
  })
  const decide = useMutation({
    mutationFn: ({ id, decision }: NonNullable<typeof review>) => invokeAdminAction<{ emailSent: boolean }>(
      decision === 'approve' ? 'approveVerificationRequest' : 'rejectVerificationRequest',
      { verificationRequestId: id, rejectionReason: reason.trim() },
    ),
    onSuccess: ({ emailSent }, { decision }) => {
      toast.success(decision === 'approve' ? 'Student approved' : 'Verification rejected', {
        description: emailSent ? 'The decision email was sent.' : 'The decision was saved. Email delivery is queued for retry.',
      })
      setReview(null)
      setPage(1)
      void queryClient.invalidateQueries({ queryKey: ['student-verification'] })
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <section className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Student verification</h1>
          <p className="mt-1 text-sm text-muted-foreground">Review student IDs and other proofs of enrollment.</p>
        </div>
        <Button variant="outline" onClick={() => void refetch()}>Refresh queue</Button>
      </div>
      {isPending && <p role="status">Loading verification requests…</p>}
      {error && <p role="alert" className="text-destructive">{error.message}</p>}
      {data?.requests.length === 0 && <p className="rounded-lg border p-5 text-muted-foreground">No pending requests on this page.</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {data?.requests.map((request) => {
          const activeReview = review?.id === request.requestId ? review : null
          const name = [request.firstName, request.lastName].filter(Boolean).join(' ')
          return (
            <li key={request.requestId} className="space-y-3 rounded-lg border p-4">
              <div>
                <h2 className="break-words font-semibold">{name || request.email}</h2>
                {name && <p className="break-words text-sm">{request.email}</p>}
                <time className="text-sm text-muted-foreground" dateTime={request.submittedAt}>
                  {new Date(request.submittedAt).toLocaleString()}
                </time>
              </div>
              {request.idImageUrl ? (
                <a href={request.idImageUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="block rounded border p-2 text-sm underline">
                  <img src={request.idImageUrl} alt="Submitted proof of enrollment" className="mx-auto mb-2 max-h-64 w-full object-contain" referrerPolicy="no-referrer" />
                  Open full-size image
                </a>
              ) : <p className="text-sm text-muted-foreground">Image unavailable. Refresh the queue to retry.</p>}
              {activeReview ? (
                <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); decide.mutate(activeReview) }}>
                  {activeReview.decision === 'reject' && (
                    <label className="block space-y-1 text-sm">
                      <span>Reason sent to the student (optional)</span>
                      <Textarea maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} disabled={decide.isPending} />
                    </label>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" variant={activeReview.decision === 'reject' ? 'destructive' : 'default'} disabled={decide.isPending}>
                      {activeReview.decision === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
                    </Button>
                    <Button type="button" variant="outline" disabled={decide.isPending} onClick={() => setReview(null)}>Cancel</Button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button disabled={!request.idImageUrl || decide.isPending} onClick={() => setReview({ id: request.requestId, decision: 'approve' })}>Approve</Button>
                  <Button variant="outline" disabled={decide.isPending} onClick={() => { setReason(''); setReview({ id: request.requestId, decision: 'reject' }) }}>Reject</Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {data && (data.total > data.pageSize || page > 1) && (
        <nav aria-label="Verification requests pagination" className="flex items-center gap-3">
          <Button variant="outline" disabled={page === 1 || decide.isPending} onClick={() => { setReview(null); setPage(page - 1) }}>Previous</Button>
          <span className="text-sm">Page {page}</span>
          <Button variant="outline" disabled={page * data.pageSize >= data.total || decide.isPending} onClick={() => { setReview(null); setPage(page + 1) }}>Next</Button>
        </nav>
      )}
    </section>
  )
}
