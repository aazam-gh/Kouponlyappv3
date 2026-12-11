import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { VerificationDocumentPreview } from './VerificationDocumentPreview'
import { Button } from '@/components/ui/button'

export type StudentDetails = { fullName?: string; firstName?: string; lastName?: string; dob?: string; phone?: string; email?: string; universityId?: string; inviteCode?: string }
type Document = { id: string; name: string; type: string; url: string | null }
export type DuplicateAlert = {
  id: string; details: StudentDetails; created_at: string; reviewed_at: string | null; reviewed_by: string | null
  comments: string | null; resolution: string | null
  matches: { accountId: string | null; name: string | null; email: string; reasons: string[] }[]
}
export type VerificationRow = {
  id: string; email: string; student_id: string | null; status: string;
  submitted_at: string; details: StudentDetails; institution: string | null;
}
export type VerificationDetail = VerificationRow & {
  emailVerified: boolean; reviewer: string | null; reviewed_at: string | null; rejection_reason: string | null;
  reviewer_comments: string | null; is_reverification: boolean; redacted_proof: boolean; documents: Document[];
  previous: { id:string; status:string; rejection_reason:string | null }[];
  fresh: { id:string; status:string }[];
  alerts: { id:string; resolution:string | null }[];
}
export const studentName = (details: StudentDetails) => details.fullName || [details.firstName, details.lastName].filter(Boolean).join(' ') || 'Unnamed student'
export const indianTime = (value: string) => new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
export const verificationLabel = (value: string) => ({
  pending:'Pending verification', approved:'Verified', verified:'Verified', rejected:'Rejected',
  revoked:'Verification revoked', profile_completed:'Verified',
}[value] || value.replaceAll('_',' '))

export function StudentIdentity({details, email, institution}: { details: StudentDetails; email: string; institution?: string | null }) {
  return <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 break-words text-sm">
    <dt>Full name</dt><dd>{studentName(details)}</dd>
    <dt>Date of birth</dt><dd>{details.dob || 'Unavailable'}</dd>
    <dt>Institution</dt><dd>{institution || details.universityId || 'Unavailable'}</dd>
    <dt>Phone</dt><dd>{details.phone || 'Unavailable'}</dd>
    <dt>Email</dt><dd>{email}</dd>
    {details.inviteCode && <><dt>Invite code</dt><dd>{details.inviteCode}</dd></>}
  </dl>
}

export function StudentVerificationDetails({request}: {request: VerificationDetail}) {
  const [preview, setPreview] = useState<Document | null>(null)
  return <div className="space-y-4">
    <StudentIdentity details={request.details} email={request.email} institution={request.institution} />
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt>Registered</dt><dd>{indianTime(request.submitted_at)}</dd>
      <dt>Email verification</dt><dd>{request.emailVerified ? 'Verified' : 'Confirmation unavailable'}</dd>
      <dt>Student verification</dt><dd>{verificationLabel(request.status)}</dd>
      {request.reviewed_at && <><dt>Reviewed</dt><dd>{indianTime(request.reviewed_at)}{request.reviewer && ' by ' + request.reviewer}</dd></>}
      {request.rejection_reason && <><dt>Rejection reasons</dt><dd>{request.rejection_reason}</dd></>}
      {request.reviewer_comments && <><dt>Reviewer comments</dt><dd className="whitespace-pre-wrap">{request.reviewer_comments}</dd></>}
    </dl>
    <div>
      <h3 className="mb-2 font-medium">Supporting documents</h3>
      {!request.documents.length && <p className="text-sm text-muted-foreground">No documents retained.</p>}
      <div className="flex flex-wrap gap-2">{request.documents.map((document, index) =>
        <Button variant="outline" key={document.id} onClick={() => setPreview(document)} disabled={!document.url}>
          {index + 1}. {document.name}{!document.url && ' (unavailable)'}
        </Button>,
      )}</div>
    </div>
    {request.previous.length > 0 && <div><h3 className="font-medium">Previous rejected applications</h3>
      {request.previous.map(item => <Link className="block text-sm underline" key={item.id} to="/admin/verification-requests" search={{view:'rejected',request:item.id}}>
        {item.rejection_reason || item.id}
      </Link>)}</div>}
    {request.fresh.length > 0 && <div><h3 className="font-medium">Fresh applications</h3>
      {request.fresh.map(item => <Link className="block text-sm underline" key={item.id} to="/admin/verification-requests" search={{request:item.id}}>
        {verificationLabel(item.status)} · {item.id}
      </Link>)}</div>}
    {request.alerts.length > 0 && <div><h3 className="font-medium">Duplicate registration alerts</h3>
      {request.alerts.map(alert => <Link className="block text-sm underline" key={alert.id} to="/admin/verification-requests" search={{view:'duplicates',alert:alert.id}}>
        {alert.resolution ? 'Reviewed' : 'Open'} · {alert.id}
      </Link>)}</div>}
    <Dialog open={!!preview} onOpenChange={open => { if (!open) setPreview(null) }}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader><DialogTitle>{preview?.name}</DialogTitle></DialogHeader>
        {preview?.url && <VerificationDocumentPreview key={preview.id} type={preview.type} url={preview.url} />}
        {preview?.url && <a className="text-sm underline" href={preview.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Open original in a new tab</a>}
      </DialogContent>
    </Dialog>
  </div>
}
