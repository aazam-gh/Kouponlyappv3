import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  indianTime, studentName, StudentIdentity, StudentVerificationDetails, verificationLabel,
  type DuplicateAlert, type VerificationDetail, type VerificationRow,
} from '@/components/admin/StudentVerificationDetails'
import { invokeAdminAction } from '@/lib/admin-actions'

const searchSchema = z.object({
  view: z.enum(['rejected','duplicates','institutions']).optional().catch(undefined),
  request: z.string().uuid().optional().catch(undefined),
  alert: z.string().uuid().optional().catch(undefined),
})
export const Route = createFileRoute('/admin/verification-requests/')({
  validateSearch: search => searchSchema.parse(search),
  component: StudentVerification,
})

type Institution = {id: string; name: string; details: string; active: boolean; total: number; verified: number; unverified: number}
const institutionQuery = {
  queryKey: ['registration-institutions'],
  queryFn: () => invokeAdminAction<{institutions: Institution[]}>('listRegistrationInstitutions',{}),
}
const rejectionReasons = [
  ['invalid_id','Invalid student ID card'], ['unreadable','Uploaded image is unclear or unreadable'],
  ['incomplete','Uploaded document is incomplete'], ['unrelated','Uploaded document is unrelated to student verification'],
  ['expired','Student ID card has expired'], ['wrong_institution','Selected institution does not match the uploaded document'],
  ['wrong_student','Student information does not match the uploaded document'],
  ['insufficient','Insufficient proof of current student enrolment'], ['unverifiable','Unable to verify student status'], ['other','Other'],
]
const views = [
  [undefined, 'Student Verification'], ['institutions', 'Colleges & Universities'],
  ['rejected', 'Rejected Applications'], ['duplicates', 'Duplicate Registration Alerts'],
] as const

function StudentVerification() {
  const search = Route.useSearch()
  const active = views.find(([value]) => value === search.view)!
  return <section className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
    <h1 className="text-2xl font-semibold">{active[1]}</h1>
    <nav aria-label="Student verification" className="flex flex-wrap gap-2">
      {views.map(([view, title]) => <Button key={title} asChild variant={view === search.view ? 'default' : 'outline'}>
        <Link to="/admin/verification-requests" search={{view}}>{title}</Link>
      </Button>)}
    </nav>
    {search.view === 'institutions' ? <Institutions /> : search.view === 'duplicates' ? <Duplicates /> : <Queue key={search.view || 'queue'} rejected={search.view === 'rejected'} />}
  </section>
}

function Queue({rejected}: {rejected: boolean}) {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const [page, setPage] = useState(1)
  const [name, setName] = useState('')
  const [status, setStatus] = useState(rejected ? 'rejected' : 'pending')
  const [institution, setInstitution] = useState('')
  const [date, setDate] = useState('')
  const institutions = useQuery(institutionQuery)
  const queue = useQuery({
    queryKey:['verification-queue',page,name,status,institution,date],
    queryFn:() => invokeAdminAction<{requests: VerificationRow[]; pageSize: number; total: number; counts: Record<string,number>}>(
      'listVerificationRequests',{page,search:name,status,institution,date}),
  })
  return <>
    {!rejected && <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {['total','pending','approved','rejected'].map(key => <div key={key} className="rounded-lg border p-4">
        <dt className="capitalize text-muted-foreground">{key}</dt>
        <dd className="text-xl font-semibold">{queue.data?.counts[key] ?? '—'}</dd>
      </div>)}
    </dl>}
    <div className="flex flex-wrap items-end gap-2">
      <Input className="w-full sm:max-w-xs" aria-label="Search applicants" placeholder="Name, birth date, phone or email" value={name} maxLength={200} onChange={e => {setName(e.target.value);setPage(1)}} />
      <select className="h-9 rounded-md border bg-background px-2" aria-label="Institution" value={institution} onChange={e => {setInstitution(e.target.value);setPage(1)}}>
        <option value="">All institutions</option>
        {institutions.data?.institutions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      {!rejected && <select className="h-9 rounded-md border bg-background px-2" aria-label="Verification status" value={status} onChange={e => {setStatus(e.target.value);setPage(1)}}>
        {['pending','approved','rejected','all','cancelled','expired'].map(value => <option key={value} value={value}>{value === 'all' ? 'All statuses' : verificationLabel(value)}</option>)}
      </select>}
      <Input className="w-auto" type="date" aria-label="Registration date in India" value={date} onChange={e => {setDate(e.target.value);setPage(1)}} />
      <Button variant="outline" onClick={() => void queue.refetch()}>Refresh</Button>
    </div>
    {queue.isPending && <p role="status">Loading applications…</p>}
    {queue.isError && <p role="alert">{queue.error.message}</p>}
    {queue.data?.requests.length === 0 && <p>No matching applications.</p>}
    <ul className="divide-y rounded-lg border">
      {queue.data?.requests.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="break-words"><p className="font-medium">{studentName(row.details)}</p><p className="text-sm text-muted-foreground">{row.email} · {row.institution || 'Institution unavailable'}</p></div>
        <div className="flex items-center gap-3"><p className="text-sm">{verificationLabel(row.status)} · {indianTime(row.submitted_at)}</p>
          <Button variant="outline" asChild><Link to="/admin/verification-requests" search={{view:search.view,request:row.id}}>Open application</Link></Button>
        </div>
      </li>)}
    </ul>
    {queue.data && <Pagination page={page} setPage={setPage} {...queue.data} />}
    {search.request && <Application key={search.request} id={search.request} close={() => void navigate({search:{view:search.view}})} />}
  </>
}

function Application({id,close}: {id:string; close:() => void}) {
  const queryClient = useQueryClient()
  const [rejecting,setRejecting] = useState(false)
  const [reasons,setReasons] = useState<string[]>([])
  const [comments,setComments] = useState('')
  const query = useQuery({
    queryKey:['verification-request',id],
    queryFn:() => invokeAdminAction<VerificationDetail>('getVerificationRequest',{id}),
    refetchInterval:240_000,
  })
  const availableRejectionReasons = query.data?.redacted_proof
    ? rejectionReasons.filter(([value]) => !['invalid_id', 'expired', 'wrong_institution'].includes(value))
    : rejectionReasons
  const review = useMutation({
    mutationFn:(approve:boolean) => invokeAdminAction<{emailSent:boolean;proofDeleted:boolean}>(
      approve ? 'approveVerificationRequest' : 'rejectVerificationRequest',
      {verificationRequestId:id,reasons:approve ? [] : reasons,comments:approve ? '' : comments},
    ),
    onSuccess:({emailSent,proofDeleted},approve) => {
      toast.success(approve ? 'Student verified' : 'Application rejected', {description:[emailSent ? 'Decision email sent.' : 'Decision email queued for retry.', proofDeleted === false ? 'Proof deletion queued for retry.' : ''].filter(Boolean).join(' ')})
      setRejecting(false)
      for (const key of ['verification-request','verification-queue','registration-institutions','student-verification-profile','admin-students'])
        void queryClient.invalidateQueries({queryKey:[key]})
    },
  })
  return <Dialog open onOpenChange={open => {if (!open) close()}}>
    <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{query.data ? studentName(query.data.details) : 'Verification application'}</DialogTitle></DialogHeader>
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.isPending && <p role="status">Loading application…</p>}
      {query.data && <StudentVerificationDetails request={query.data} />}
      {query.data?.status === 'pending' && <>
        {query.data.redacted_proof && <p className="text-sm">Confirm the visible name matches the request and the proof shows current enrollment. The uploaded file is deleted after the decision.</p>}
        {rejecting ? <form className="space-y-3 rounded-md border p-4" onSubmit={e => {e.preventDefault();review.mutate(false)}}>
          <h3 className="font-semibold">Reject this student application?</h3>
          <p className="text-sm">{query.data.is_reverification
            ? 'The student keeps their account and redemption history. Redemption remains restricted and they will receive an email explaining the decision.'
            : 'The account will be deactivated and its sessions revoked. The student will receive an email with the reasons and can continue browsing as a guest. They can try another verification method or submit updated proof.'}</p>
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">Rejection reasons</legend>
            {availableRejectionReasons.map(([value,label]) => <label key={value} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={reasons.includes(value)} onChange={e => setReasons(current => e.target.checked ? [...current,value] : current.filter(reason => reason !== value))} />{label}
            </label>)}
          </fieldset>
          <Textarea aria-label="Administrator comments" placeholder="Administrator comments" value={comments} maxLength={2000} onChange={e => setComments(e.target.value)} />
          <Button type="button" variant="outline" onClick={() => setRejecting(false)}>Cancel</Button>{' '}
          <Button type="submit" variant="destructive" disabled={review.isPending || !reasons.length || reasons.includes('other') && !comments.trim()}>Confirm Rejection</Button>
        </form> : <div className="flex gap-2">
          <Button disabled={review.isPending || !query.data.documents.length} onClick={() => review.mutate(true)}>Verify Student</Button>
          <Button disabled={review.isPending} variant="outline" onClick={() => setRejecting(true)}>Reject Application</Button>
        </div>}
        {review.isError && <p role="alert">{review.error.message}</p>}
      </>}
    </DialogContent>
  </Dialog>
}

function Institutions() {
  const query = useQuery(institutionQuery)
  const queryClient = useQueryClient()
  const empty = {name:'',details:'',active:true}
  const [editing,setEditing] = useState<(typeof empty & {id?:string}) | null>(null)
  const save = useMutation({
    mutationFn:(values: NonNullable<typeof editing>) => invokeAdminAction('saveRegistrationInstitution',values),
    onSuccess:() => {setEditing(null);void query.refetch()},
  })
  const remove = useMutation({
    mutationFn:(id:string) => invokeAdminAction('deleteRegistrationInstitution',{id}),
    onSuccess:() => {toast.success('Institution deleted');void queryClient.invalidateQueries({queryKey:institutionQuery.queryKey})},
    onError:error => toast.error(error instanceof Error ? error.message : 'Could not delete institution'),
  })
  return <>
    <Button onClick={() => {save.reset();setEditing(empty)}}>Add institution</Button>
    {query.isError && <p role="alert">{query.error.message}</p>}
    {query.isPending && <p role="status">Loading institutions…</p>}
    <ul className="divide-y rounded-lg border">
      {query.data?.institutions.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><p className="font-medium">{item.name}</p>{item.details && <p className="text-sm">{item.details}</p>}
          <p className="text-sm text-muted-foreground">{item.active ? 'Enabled' : 'Disabled'} · {item.total} registered · {item.verified} verified · {item.unverified} unverified</p></div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => {save.reset();setEditing({...item,details:item.details || ''})}}>Edit</Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => {if(window.confirm(`Delete ${item.name}? Students linked to this institution will become unassigned.`)) remove.mutate(item.id)}}>Delete</Button></div>
      </li>)}
    </ul>
    <Dialog open={!!editing} onOpenChange={open => {if (!open) setEditing(null)}}>
      <DialogContent><DialogHeader><DialogTitle>{editing?.id ? 'Edit institution' : 'Add institution'}</DialogTitle></DialogHeader>
        {editing && <form className="space-y-4" onSubmit={e => {e.preventDefault();save.mutate(editing)}}>
          <label className="block space-y-1">Institution name<Input required maxLength={180} value={editing.name} onChange={e => setEditing({...editing,name:e.target.value})} /></label>
          <label className="block space-y-1">Details<Textarea maxLength={1000} value={editing.details} onChange={e => setEditing({...editing,details:e.target.value})} /></label>
          <label className="flex gap-2"><input type="checkbox" checked={editing.active} onChange={e => setEditing({...editing,active:e.target.checked})} />Enabled for registration</label>
          {save.isError && <p role="alert">{save.error.message}</p>}
          <Button type="submit" disabled={save.isPending || !editing.name.trim()}>Save institution</Button>
        </form>}
      </DialogContent>
    </Dialog>
  </>
}

function Duplicates() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const [page,setPage] = useState(1)
  const [status,setStatus] = useState('all')
  const query = useQuery({
    queryKey:['duplicate-registrations',page,status,search.alert],
    queryFn:() => invokeAdminAction<{alerts:DuplicateAlert[];total:number;pageSize:number}>('listDuplicateRegistrations',
      {page:search.alert ? 1 : page,status:search.alert ? 'all' : status,id:search.alert}),
  })
  const institutions = useQuery(institutionQuery)
  return <>
    {search.alert ? <Button variant="outline" onClick={() => void navigate({search:{view:'duplicates'}})}>All alerts</Button>
      : <select className="h-9 rounded-md border bg-background px-2" aria-label="Alert status" value={status} onChange={e => {setStatus(e.target.value);setPage(1)}}>
        <option value="all">All alerts</option><option value="open">Open</option><option value="reviewed">Reviewed</option>
      </select>}
    {query.isPending && <p role="status">Loading alerts…</p>}
    {query.isError && <p role="alert">{query.error.message}</p>}
    {query.data?.alerts.length === 0 && <p>No matching alerts.</p>}
    <div className="grid gap-3 lg:grid-cols-2">
      {query.data?.alerts.map(alert => <DuplicateCard key={alert.id} alert={alert} institution={institutions.data?.institutions.find(item => item.id === alert.details.universityId)?.name} onSave={() => void query.refetch()} />)}
    </div>
    {query.data && !search.alert && <Pagination page={page} setPage={setPage} {...query.data} />}
  </>
}

function DuplicateCard({alert,institution,onSave}: {alert:DuplicateAlert;institution?:string;onSave:() => void}) {
  const [comments,setComments] = useState('')
  const mistakenAllowed = alert.matches.every(match => match.accountId && match.reasons.every(reason => reason === 'name_and_date_of_birth'))
  const review = useMutation({
    mutationFn:(resolution:string) => invokeAdminAction('reviewDuplicateRegistration',{id:alert.id,resolution,comments}),
    onSuccess:onSave,
  })
  return <article className="space-y-3 rounded-md border p-4">
    <div><h2 className="font-semibold">{alert.resolution ? 'Reviewed alert' : 'Open alert'}</h2><p className="text-sm">{indianTime(alert.created_at)}</p></div>
    <StudentIdentity details={alert.details} email={alert.details.email || 'Unavailable'} institution={institution} />
    <div><h3 className="font-medium">Matched accounts</h3>
      {alert.matches.map((match,index) => <p key={index} className="break-words text-sm">
        {match.accountId ? <Link className="underline" to="/admin/students/$studentId/settings" params={{studentId:match.accountId}} search={{pageSize:10,page:1,search:'',sort:'created_desc'}}>{match.name || match.email}</Link> : match.name || match.email}
        {' · '}{match.email}{' · '}{match.reasons.map(reason => reason.replaceAll('_',' ')).join(', ')}
      </p>)}
    </div>
    {alert.reviewed_at ? <p className="text-sm">{alert.resolution?.replaceAll('_',' ')} · {indianTime(alert.reviewed_at)}<br />{alert.comments}</p>
      : <div className="space-y-2">
        <Textarea aria-label="Review comments" placeholder="Review comments" maxLength={2000} value={comments} onChange={e => setComments(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!comments.trim() || review.isPending} onClick={() => review.mutate('confirmed')}>Confirm duplicate</Button>
          <Button disabled={!comments.trim() || !mistakenAllowed || review.isPending} onClick={() => review.mutate('mistaken_name_match')}>Clear mistaken name match</Button>
        </div>
        {!mistakenAllowed && <p className="text-sm text-muted-foreground">Correct conflicting contact information on the existing account before the applicant tries again.</p>}
        {review.isError && <p role="alert">{review.error.message}</p>}
      </div>}
  </article>
}

function Pagination({page,setPage,total,pageSize}: {page:number;setPage:(page:number) => void;total:number;pageSize:number}) {
  if (page === 1 && total <= pageSize) return null
  return <nav aria-label="Pagination" className="flex items-center gap-3">
    <Button variant="outline" disabled={page === 1} onClick={() => setPage(page-1)}>Previous</Button>
    <span>Page {page}</span>
    <Button variant="outline" disabled={page * pageSize >= total} onClick={() => setPage(page+1)}>Next</Button>
  </nav>
}
