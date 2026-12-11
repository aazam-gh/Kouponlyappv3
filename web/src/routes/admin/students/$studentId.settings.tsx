import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { z } from 'zod'
import { adminStudentsQuery } from '@/lib/admin-students'
import { useState } from 'react'
import { invokeAdminAction } from '@/lib/admin-actions'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { indianTime, verificationLabel, StudentVerificationDetails, type VerificationDetail } from '@/components/admin/StudentVerificationDetails'
import { supabase } from '@/lib/supabase'
import { studentsSearchSchema } from './index'
import { TransactionActivity } from '@/components/admin/TransactionActivity'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

export const Route = createFileRoute('/admin/students/$studentId/settings')({
  validateSearch: (search) => studentsSearchSchema.parse(search),
  params: { parse: params => ({ studentId: z.string().uuid().parse(params.studentId) }) },
  component: StudentProfile,
})
const date = (value: string) => new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })

function StudentProfile() {
  const { studentId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const queryClient = useQueryClient()
  const query = useQuery(adminStudentsQuery('', 1, 10, studentId))
  const deleteStudent = useMutation({
    mutationFn: () => invokeAdminAction<{success:boolean}>('deleteStudentUser', {uid:studentId}),
    onSuccess: async () => {
      toast.success('Student account deleted')
      await queryClient.invalidateQueries({queryKey:['admin-students']})
      await navigate({to:'/admin/students',search})
    },
    onError: (error:Error) => toast.error(`Could not delete student: ${error.message}`),
  })
  const refreshCoupons = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('kouponly_admin_refresh_coupons', { p_user_id: studentId })
      if (error) throw error
      return data as { roundNumber: number }
    },
    onSuccess: () => query.refetch(),
  })
  const student = query.data?.students[0]
  const confirmCouponRefresh = () => {
    if (!student || !window.confirm(`Restore offer access for ${student.name}? All active offers will be available again for the current membership period. Previous transactions will remain in history.`)) return
    refreshCoupons.mutate()
  }
  const confirmStudentDeletion = () => {
    if (!student || !window.confirm(`Permanently delete ${student.name} (${student.email})? This deletes their Kouponly account and transaction records. This cannot be undone.`)) return
    deleteStudent.mutate()
  }
  return <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-8">
    <div className="flex items-center justify-between gap-4"><Link to="/admin/students" search={search} className="flex items-center gap-2 text-sm"><ArrowLeft size={18} />Students & profiles</Link>
      <div className="flex flex-wrap gap-2">
        {student && <Button variant="destructive" disabled={deleteStudent.isPending} onClick={confirmStudentDeletion}>{deleteStudent.isPending ? 'Deleting student…' : 'Delete student'}</Button>}
        <Button variant="outline" disabled={query.isFetching || deleteStudent.isPending} onClick={() => void query.refetch()}>Refresh profile</Button>
      </div></div>
    {query.isError ? <p role="alert" className="text-destructive">Could not load profile: {query.error.message}</p> : query.isPending ? <p>Loading profile…</p> : !student ? <p>Student not found.</p> : <>
      <div><h1 className="text-2xl font-semibold">{student.name}</h1><p className="text-muted-foreground">{student.email}</p></div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardHeader><CardTitle>Profile</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
          <p>Email: {student.emailVerifiedAt ? `Verified ${date(student.emailVerifiedAt)}` : 'Awaiting verification'}</p>
          <p>City: {student.city || 'Not provided'}</p><p>University: {student.university || 'Not provided'}</p><p>Campus: {student.campus || 'Not provided'}</p>
          <p>Date of birth: {student.dateOfBirth || 'Not provided'}</p><p>Phone: {student.phone || 'Not provided'}</p><p>Joined: {date(student.createdAt)}</p>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Monthly offer access</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
          <p><strong>{student.consumedThisMonth}</strong> transactions this month, across all rounds.</p>
          {student.couponMonth ? <><p>Current round: {student.couponMonth.roundNumber + 1}</p>{typeof student.couponMonth.usedOffers === 'number' ? <p>{student.couponMonth.usedOffers} offers used in this round.</p> : null}<p>Month ends: {date(student.couponMonth.endsAt)}</p></> : <p>{student.emailVerifiedAt ? 'The month is allocated when this student next opens their offers.' : 'A verified email is required for offer access.'}</p>}
          <p className="text-muted-foreground">Refresh every offer in the current membership period. Previous transactions stay in history.</p>
          <Button variant="outline" disabled={refreshCoupons.isPending} onClick={confirmCouponRefresh}>
            {refreshCoupons.isPending ? 'Restoring access…' : 'Restore offer access'}
          </Button>
          {refreshCoupons.isError ? <p role="alert" className="text-destructive">Could not restore offer access: {refreshCoupons.error.message}</p> : null}
          {refreshCoupons.isSuccess ? <p role="status">Offer access restored. Current round: {refreshCoupons.data.roundNumber + 1}.</p> : null}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Personal invite</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
          <p className="font-mono text-2xl font-semibold">{student.inviteCode ?? 'Not allocated'}</p>
          <p>{student.referralRefreshes} / {student.referralLimit} lifetime refreshes used.</p><p>{student.invitedFriends} friends linked to this invite.</p>
        </CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle>Referred friends</CardTitle></CardHeader><CardContent className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Email</TableHead><TableHead>Status</TableHead><TableHead>Joined (India)</TableHead></TableRow></TableHeader>
        <TableBody>{query.data?.referrals?.map(friend => <TableRow key={friend.id}><TableCell>{friend.email ?? 'Deleted account'}</TableCell><TableCell>{friend.status}{friend.reason && <p className="text-xs text-muted-foreground">{friend.reason.replaceAll('_', ' ').toLowerCase()}</p>}</TableCell><TableCell>{date(friend.createdAt)}</TableCell></TableRow>)}{!query.data?.referrals?.length && <TableRow><TableCell colSpan={3}>No referred friends yet.</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
      <Card><CardHeader><CardTitle>Saved vendors & offers</CardTitle></CardHeader><CardContent className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Saved item</TableHead><TableHead>Type</TableHead><TableHead>Saved (India)</TableHead></TableRow></TableHeader><TableBody>
        {query.data?.savedItems?.map(item => <TableRow key={item.id}><TableCell>{item.vendorId ? <Link to="/admin/vendors/$vendorId/settings/branding" params={{ vendorId: item.vendorId }} className="hover:underline">{item.title}</Link> : item.title}</TableCell><TableCell>{item.type}</TableCell><TableCell>{date(item.savedAt)}</TableCell></TableRow>)}
        {!query.data?.savedItems?.length && <TableRow><TableCell colSpan={3}>No saved items yet.</TableCell></TableRow>}
      </TableBody></Table></CardContent></Card>
      <VerificationProfile id={studentId} />
      <TransactionActivity userId={studentId} />
    </>}
  </div>
}

function VerificationProfile({id}: {id:string}) {
  const [revoking,setRevoking] = useState(false)
  const [reason,setReason] = useState('')
  const [requestDocuments,setRequestDocuments] = useState(false)
  const [correcting,setCorrecting] = useState(false)
  const [phone,setPhone] = useState('')
  const [contactReason,setContactReason] = useState('')
  const query = useQuery({
    queryKey:['student-verification-profile',id],
    queryFn:() => invokeAdminAction<{
      student:{verification_status:string;verification_method:string | null;phone:string | null};
      history:VerificationDetail[];
      audit:{actor_id:string;action:string;details:{reason?:string};created_at:string}[];
      alerts:{id:string;resolution:string | null}[];
    }>('getStudentVerificationProfile',{id}),
    refetchInterval:240_000,
  })
  const revoke = useMutation({
    mutationFn:() => invokeAdminAction('revokeStudentVerification',{id,reason,requestDocuments}),
    onSuccess:() => {setRevoking(false);setReason('');setRequestDocuments(false);void query.refetch()},
  })
  const correct = useMutation({
    mutationFn:() => invokeAdminAction('correctStudentPhone',{id,phone,reason:contactReason}),
    onSuccess:() => {setCorrecting(false);setContactReason('');void query.refetch()},
  })
  return <Card>
    <CardHeader><CardTitle>Student verification</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      {query.isPending && <p role="status">Loading verification history…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.data && <>
        <p>{verificationLabel(query.data.student.verification_status)}</p>
        {query.data.student.verification_method && <p className="text-sm text-muted-foreground">
          {query.data.student.verification_method === 'document' ? 'Document-Based Verification' : 'Institutional Email Verification'}
        </p>}
        <div className="flex flex-wrap gap-2">
          {query.data.student.verification_status === 'verified' && <Button variant="outline" onClick={() => {setRequestDocuments(false);setRevoking(true)}}>Revoke verification</Button>}
          {['verified','revoked'].includes(query.data.student.verification_status) && <Button variant="outline" onClick={() => {setRequestDocuments(true);setRevoking(true)}}>Request updated documents</Button>}
          <Button variant="outline" onClick={() => {correct.reset();setPhone(query.data.student.phone || '');setCorrecting(true)}}>Correct phone number</Button>
        </div>
        {query.data.history.map(request => <details key={request.id} className="space-y-3 rounded-lg border p-4">
          <summary className="cursor-pointer font-medium">{verificationLabel(request.status)} · {indianTime(request.submitted_at)}</summary>
          <StudentVerificationDetails request={request} />
        </details>)}
        {query.data.audit.map(event => <p key={event.created_at} className="text-sm">Verification revoked on {indianTime(event.created_at)} · {event.details.reason}</p>)}
        {query.data.alerts.map(alert => <Link key={alert.id} className="block text-sm underline" to="/admin/verification-requests" search={{view:'duplicates',alert:alert.id}}>
          Duplicate registration alert · {alert.resolution ? 'Reviewed' : 'Open'}
        </Link>)}
      </>}
    </CardContent>
    <Dialog open={revoking} onOpenChange={setRevoking}>
      <DialogContent><DialogHeader><DialogTitle>{requestDocuments ? 'Request updated student documents?' : 'Revoke this student’s verification?'}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={event => {event.preventDefault();revoke.mutate()}}>
          <p className="text-sm">This will block redemptions and giveaways. The student keeps their account and redemption history.</p>
          <Textarea aria-label="Revocation reason" required value={reason} onChange={event => setReason(event.target.value)} maxLength={2000} />
          {revoke.isError && <p role="alert">{revoke.error.message}</p>}
          <Button variant="destructive" type="submit" disabled={!reason.trim() || revoke.isPending}>{requestDocuments ? 'Request documents' : 'Confirm revocation'}</Button>
        </form>
      </DialogContent>
    </Dialog>
    <Dialog open={correcting} onOpenChange={setCorrecting}>
      <DialogContent><DialogHeader><DialogTitle>Correct registered phone number</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={event => {event.preventDefault();correct.mutate()}}>
          <Input type="tel" aria-label="Phone number with country code" placeholder="+91" required value={phone} onChange={event => setPhone(event.target.value)} />
          <Textarea aria-label="Correction reason" required value={contactReason} onChange={event => setContactReason(event.target.value)} maxLength={2000} />
          {correct.isError && <p role="alert">{correct.error.message}</p>}
          <Button type="submit" disabled={!phone.trim() || !contactReason.trim() || correct.isPending}>Save correction</Button>
        </form>
      </DialogContent>
    </Dialog>
  </Card>
}
