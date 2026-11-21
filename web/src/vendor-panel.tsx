import { useEffect, useMemo, useState } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { VENDOR_TRANSACTION_PAGE_SIZE, vendorChartDataQueryOptions, vendorQueryOptions, vendorStatsQueryOptions, vendorTransactionsQueryOptions, type ChartRange, type VendorPortalTransaction } from '@/queries'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowLeft, BarChart3, Building2, CalendarDays, CircleDollarSign, Clock3, Download, KeyRound, LayoutDashboard, LogOut, Mail, Menu, ReceiptText, ShieldCheck, Tag, UserRound, X } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { VendorCredentials, VendorCredentialLink } from '@/components/vendor-credentials'
import { VendorAccountManager } from '@/components/vendor-account-manager'
import { vendorCredentials } from '@/lib/vendor-credentials'
import kouponlyLogo from '../../mobile/assets/images/kouponly-logo.png'

type VendorSession = { user: User; vendorId: string }
type VendorPanelAppProps = { queryClient: QueryClient }

async function usernameEmail(username: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(username))
  const localPart = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  return `${localPart}@vendor.kouponly.invalid`
}

async function getVendorMembership(userId: string) {
  const { data, error } = await supabase
    .from('couponly_vendor_memberships')
    .select('vendor_id,role')
    .eq('user_id', userId)
    .in('role', ['owner', 'manager'])
    .order('vendor_id')
    .limit(2)
  if (error) throw error
  const memberships = data ?? []
  if (!memberships.length) throw new Error('This account is not linked to a vendor.')
  if (memberships.length > 1) throw new Error('This account is linked to more than one vendor. Ask an administrator to set its primary vendor.')
  return String(memberships[0].vendor_id)
}

export function VendorPanelApp({ queryClient }: VendorPanelAppProps) {
  if (normalizeVendorPath(window.location.pathname) === '/credentials') return <VendorCredentialLink />
  return <AuthenticatedVendorPanel queryClient={queryClient} />
}

function normalizeVendorPath(path: string) {
  return path.replace(/\/+$/, '') || '/'
}

const vendorPages = new Map([
  ['/', 'dashboard'], ['/login', 'dashboard'], ['/dashboard', 'dashboard'],
  ['/transactions', 'transactions'], ['/offers', 'offers'], ['/profile', 'profile'],
  ['/contact-us', 'contact'], ['/password', 'password'],
])

function AuthenticatedVendorPanel({ queryClient }: VendorPanelAppProps) {
  const [session, setSession] = useState<VendorSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [path, setPath] = useState(() => normalizeVendorPath(window.location.pathname))

  useEffect(() => {
    let alive = true
    const applySession = async (user: User | null) => {
      if (!user) {
        if (!alive) return
        setSession(null)
        setLoading(false)
        return
      }
      try {
        const vendorId = await getVendorMembership(user.id)
        if (alive) { setSession({ user, vendorId }); setLoading(false) }
      } catch {
        if (alive) { setSession(null); setLoading(false) }
      }
    }
    void supabase.auth.getSession().then(({ data }) => applySession(data.session?.user ?? null))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, authSession) => {
      queryClient.clear()
      queueMicrotask(() => { void applySession(authSession?.user ?? null) })
    })
    const onPopState = () => setPath(normalizeVendorPath(window.location.pathname))
    window.addEventListener('popstate', onPopState)
    return () => { alive = false; subscription.unsubscribe(); window.removeEventListener('popstate', onPopState) }
  }, [queryClient])

  const navigate = (to: string) => {
    window.history.pushState({}, '', to)
    setPath(to)
  }

  const page = vendorPages.get(path)
  if (!page) return <main className="grid min-h-screen place-content-center gap-3 p-4 text-center"><h1 className="text-2xl font-semibold">Page not found</h1><a href="/" className="underline">Go to Vendor Panel</a></main>
  if (loading) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading Vendor Panel…</div>
  if (!session) return <LoginPage onSuccess={async (user) => {
    const vendorId = await getVendorMembership(user.id)
    setSession({ user, vendorId })
    if (path === '/' || path === '/login') {
      setPath('/dashboard')
      window.history.replaceState({}, '', '/dashboard')
    }
  }} />

  return <VendorShell session={session} page={page} navigate={navigate} onLogout={async () => {
    await supabase.auth.signOut()
    queryClient.clear()
    setSession(null)
    navigate('/login')
  }}>
    {page === 'transactions' ? <TransactionsPage vendorId={session.vendorId} queryClient={queryClient} /> : page === 'offers' ? <OffersPage vendorId={session.vendorId} queryClient={queryClient} /> : page === 'profile' ? <ProfilePage vendorId={session.vendorId} /> : page === 'contact' ? <section className="max-w-2xl space-y-4"><h2 className="text-xl font-semibold">Contact Account Manager</h2><VendorAccountManager vendorId={session.vendorId} /></section> : page === 'password' ? <VendorCredentials /> : <DashboardPage vendorId={session.vendorId} />}
  </VendorShell>
}

function LoginPage({ onSuccess }: { onSuccess: (user: User) => Promise<void> }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setSubmitting(true)
    try {
      let { data, error: loginError } = await supabase.auth.signInWithPassword({ email: await usernameEmail(username), password })
      if (loginError) {
        const byUsername = await supabase.auth.signInWithPassword({ email: username, password })
        data = byUsername.data
        loginError = byUsername.error
      }
      if (loginError || !data.user) throw loginError ?? new Error('Unable to sign in.')
      try { await onSuccess(data.user) } catch (membershipError) {
        await supabase.auth.signOut()
        throw membershipError
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in. Check your username and password.')
    } finally { setSubmitting(false) }
  }
  if (showForgotPassword) return <ForgotPasswordPage onBack={() => setShowForgotPassword(false)} />
  return <main className="flex min-h-screen items-center justify-center bg-[#E8FAF0] p-4">
    <section className="w-full max-w-md rounded-2xl border bg-white p-8 shadow-sm">
      <div className="mb-7 flex flex-col items-center text-center"><img src={kouponlyLogo} alt="Kouponly" className="mb-5 h-12 w-auto object-contain" /><p className="m-0 text-xs font-semibold uppercase tracking-[.16em] text-[#18B952]">Vendor Panel</p><h1 className="m-0 mt-2 text-2xl font-bold text-[#0A0F0C]">Sign in to your account</h1></div>
      <p className="mb-6 text-sm text-muted-foreground">View your transactions and business analytics.</p>
      <form onSubmit={submit} className="space-y-4">
        <label className="grid gap-1.5 text-sm font-medium">Username<input autoComplete="username" required value={username} onChange={e => setUsername(e.target.value)} className="h-11 rounded-lg border px-3 font-normal" /></label>
        <label className="grid gap-1.5 text-sm font-medium">Password<input autoComplete="current-password" type="password" required value={password} onChange={e => setPassword(e.target.value)} className="h-11 rounded-lg border px-3 font-normal" /></label>
        <div className="-mt-2 text-right"><button type="button" onClick={() => setShowForgotPassword(true)} className="text-sm font-medium text-[#18B952] hover:underline">Forgot password?</button></div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button className="h-11 w-full rounded-lg bg-[#18B952] font-semibold text-[#0A0F0C] hover:brightness-95 disabled:opacity-60" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="mt-5 flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" />Vendor data is available only to accounts assigned to that vendor.</p>
    </section>
  </main>
}

function ForgotPasswordPage({ onBack }: { onBack: () => void }) {
  const [identifier, setIdentifier] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setMessage('')
    setSubmitting(true)
    try {
      const result = await vendorCredentials('requestReset', { username: identifier })
      setMessage(result.message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to send a password reset link.')
    } finally {
      setSubmitting(false)
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f5f7f5] p-4">
    <section className="w-full max-w-md rounded-2xl border bg-white p-8 shadow-sm">
      <button type="button" onClick={onBack} className="mb-6 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Back to sign in</button>
      <div className="mb-6 flex items-center gap-3"><div className="rounded-xl bg-green-100 p-3 text-green-700"><Mail /></div><div><p className="m-0 text-xs font-semibold uppercase tracking-[.16em] text-green-700">Vendor Panel</p><h1 className="m-0 mt-1 text-2xl font-bold">Reset your password</h1></div></div>
      <p className="mb-6 text-sm text-muted-foreground">Enter your username. We’ll send a link to your verified recovery email. If you haven’t verified a recovery email, contact your Kouponly administrator.</p>
      <form onSubmit={submit} className="space-y-4">
        <label className="grid gap-1.5 text-sm font-medium">Username<input autoComplete="username" required maxLength={128} value={identifier} onChange={e => setIdentifier(e.target.value)} className="h-11 rounded-lg border px-3 font-normal" /></label>
        {message && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button className="h-11 w-full rounded-lg bg-green-600 font-semibold text-white hover:bg-green-700 disabled:opacity-60" disabled={submitting}>{submitting ? 'Sending…' : 'Send reset link'}</button>
      </form>
    </section>
  </main>
}

function VendorShell({ session, page, navigate, onLogout, children }: { session: VendorSession; page: string; navigate: (to: string) => void; onLogout: () => void; children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const links = [
    { id: 'dashboard', label: 'Overview', href: '/dashboard', Icon: LayoutDashboard },
    { id: 'transactions', label: 'Transactions', href: '/transactions', Icon: ReceiptText },
    { id: 'offers', label: 'Offers', href: '/offers', Icon: Tag },
    { id: 'profile', label: 'Business profile', href: '/profile', Icon: UserRound },
    { id: 'contact', label: 'Contact Us', href: '/contact-us', Icon: Mail },
    { id: 'password', label: 'Password', href: '/password', Icon: KeyRound },
  ]
  const name = String(session.user.user_metadata?.full_name || session.user.user_metadata?.username || 'Vendor')
  const username = String(session.user.user_metadata?.username || session.user.email || '')
  const goTo = (href: string) => { setMenuOpen(false); navigate(href) }
  return <div className="min-h-screen bg-[#f5f7f5] md:flex">
    <aside className="hidden w-full shrink-0 border-b bg-white p-3 sm:p-4 md:flex md:min-h-screen md:w-64 md:flex-col md:border-b-0 md:border-r md:p-5">
      <div className="mb-3 flex items-center gap-3 md:mb-6"><div className="rounded-xl bg-green-100 p-2 text-green-700"><Building2 className="size-5" /></div><p className="m-0 min-w-0 truncate text-sm font-bold">{name}</p></div>
      <nav aria-label="Vendor navigation" className="-mx-1 flex gap-1 overflow-x-auto pb-1 md:mx-0 md:flex-col md:gap-2 md:overflow-visible md:pb-0">{links.map(({ id, label, href, Icon }) => <button key={id} onClick={() => navigate(href)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs sm:text-sm md:w-full md:gap-3 ${page === id ? 'bg-green-50 font-semibold text-green-800' : 'text-muted-foreground hover:bg-gray-50'}`}><Icon className="size-4" />{label}</button>)}</nav>
      <div className="mt-auto border-t pt-4"><p className="m-0 truncate text-sm font-semibold">{name}</p><p className="m-0 truncate text-xs text-muted-foreground">{username}</p><button className="mt-3 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground" onClick={onLogout}><LogOut className="size-4" />Sign out</button></div>
    </aside>
    <main className="min-w-0 flex-1"><header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-white px-4 sm:px-5 md:static md:h-auto md:px-8 md:py-4"><h1 className="m-0 hidden text-lg font-semibold md:block">{links.find(link => link.id === page)?.label ?? 'Overview'}</h1><button type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} aria-controls="vendor-mobile-menu" className="grid size-10 shrink-0 place-items-center rounded-full text-foreground hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 md:hidden" onClick={() => setMenuOpen(open => !open)}>{menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}</button><div className="flex min-w-0 items-center gap-2 md:hidden"><Building2 className="size-5 shrink-0 text-green-700" /><span className="truncate text-base font-semibold">{name}</span></div></header>{menuOpen && <div className="fixed inset-0 z-50 md:hidden"><button type="button" aria-label="Close navigation menu" className="absolute inset-0 size-full bg-black/35" onClick={() => setMenuOpen(false)} /><section id="vendor-mobile-menu" role="dialog" aria-modal="true" aria-label="Vendor menu" className="absolute inset-y-0 right-0 flex h-dvh w-[min(20rem,88vw)] flex-col bg-white px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] shadow-xl"><div className="mb-6 flex items-center justify-between gap-3 border-b pb-4"><div className="min-w-0"><p className="m-0 truncate font-semibold">{name}</p><p className="m-0 truncate text-xs text-muted-foreground">{username}</p></div><button type="button" aria-label="Close navigation menu" className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-gray-100" onClick={() => setMenuOpen(false)}><X className="size-5" /></button></div><nav aria-label="Vendor navigation" className="grid gap-1">{links.map(({ id, label, href, Icon }) => <button key={id} onClick={() => goTo(href)} className={`flex min-h-12 items-center gap-3 rounded-lg px-3 text-left text-sm ${page === id ? 'bg-green-50 font-semibold text-green-800' : 'text-muted-foreground hover:bg-gray-50'}`}><Icon className="size-5" />{label}</button>)}</nav><button className="mt-auto flex min-h-12 items-center gap-3 border-t px-3 pt-3 text-left text-sm text-muted-foreground hover:text-foreground" onClick={onLogout}><LogOut className="size-5" />Sign out</button></section></div>}<div className="mx-auto w-full max-w-7xl p-3 sm:p-4 md:p-8">{children}</div></main>
  </div>
}

function DashboardPage({ vendorId }: { vendorId: string }) {
  const [range, setRange] = useState<ChartRange>('30d')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const stats = useQuery(vendorStatsQueryOptions(vendorId))
  const chart = useQuery(vendorChartDataQueryOptions(vendorId, range, from, to))
  const cards = [
    { label: 'Revenue', value: money(stats.data?.totalRevenue), Icon: CircleDollarSign },
    { label: 'Redemptions', value: count(stats.data?.totalRedemptions), Icon: ReceiptText },
    { label: 'This month', value: count(stats.data?.thisMonthRedemptions), Icon: CalendarDays },
    { label: 'Unique customers', value: count(stats.data?.uniqueCustomers), Icon: UserRound },
    { label: 'Active offers', value: count(stats.data?.activeOffers), Icon: BarChart3 },
  ]
  if (stats.isLoading || chart.isLoading) return <Loading />
  if (stats.isError || chart.isError) return <ErrorPanel message="Analytics could not be loaded. Check your connection and try again." onRetry={() => void Promise.all([stats.refetch(), chart.refetch()])} />
  return <div className="space-y-6">
    <div><h2 className="m-0 text-2xl font-bold">Business overview</h2><p className="mb-0 mt-1 text-sm text-muted-foreground">A read-only snapshot of your vendor activity.</p></div>
    <div className="grid grid-cols-6 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-5">{cards.map(({ label, value, Icon }, index) => <article key={label} className={`${index < 2 ? 'col-span-3' : 'col-span-2'} min-w-0 rounded-xl border bg-white p-3 shadow-sm sm:col-span-1 sm:p-4`}><div className="flex items-center justify-between gap-1 text-xs text-muted-foreground sm:text-sm"><span>{label}</span><Icon className="size-4 shrink-0" /></div><p className="mb-0 mt-2 truncate text-xl font-bold sm:mt-3 sm:text-2xl">{value}</p></article>)}</div>
    <section className="rounded-xl border bg-white p-3 shadow-sm sm:p-5 md:p-6"><div className="mb-4 flex flex-col gap-4 sm:mb-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"><div><h3 className="m-0 text-lg font-semibold">Revenue and redemptions</h3><p className="mb-0 mt-1 text-sm text-muted-foreground">Completed transactions over time</p></div><div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap"><label className="grid min-w-0 gap-1 text-sm text-muted-foreground">From<input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} className="min-h-10 min-w-0 w-full rounded-md border px-2 py-1.5 text-sm text-foreground" /></label><label className="grid min-w-0 gap-1 text-sm text-muted-foreground">To<input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className="min-h-10 min-w-0 w-full rounded-md border px-2 py-1.5 text-sm text-foreground" /></label>{!from && !to ? <select value={range} onChange={e => setRange(e.target.value as ChartRange)} className="col-span-2 h-10 rounded-md border bg-white px-3 text-base sm:col-span-1"><option value="7d">7 days</option><option value="30d">30 days</option><option value="90d">90 days</option></select> : <button onClick={() => { setFrom(''); setTo('') }} className="col-span-2 min-h-10 px-2 text-sm underline sm:col-span-1">Clear dates</button>}</div></div>
      <div className="h-[65vh] min-h-[25rem] max-h-[38rem] sm:h-[30rem] sm:min-h-0 sm:max-h-none lg:h-[38rem]">{chart.data?.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={chart.data} margin={{ left: 8, right: 12, top: 8, bottom: 8 }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" tick={{ fontSize: 12 }} minTickGap={18} /><YAxis yAxisId="revenue" width={58} orientation="left" tickFormatter={value => `₹${Number(value).toLocaleString('en-IN')}`} tick={{ fontSize: 12 }} /><YAxis yAxisId="redemptions" width={30} orientation="right" allowDecimals={false} tick={{ fontSize: 12 }} /><Tooltip formatter={(value, name) => name === 'revenue' ? [money(value), 'Revenue'] : [count(value), 'Redemptions']} contentStyle={{ fontSize: 14, padding: '10px 12px' }} labelStyle={{ fontSize: 14, fontWeight: 600 }} itemStyle={{ fontSize: 14 }} /><Area yAxisId="revenue" type="monotone" dataKey="revenue" name="revenue" stroke="#16a34a" fill="#bbf7d0" /><Area yAxisId="redemptions" type="monotone" dataKey="redemptions" name="redemptions" stroke="#2563eb" fill="#bfdbfe" /></AreaChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No activity in this period.</div>}</div>
    </section>
  </div>
}

function TransactionsPage({ vendorId, queryClient }: { vendorId: string; queryClient: QueryClient }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const query = useQuery(vendorTransactionsQueryOptions(vendorId, from, to, page * VENDOR_TRANSACTION_PAGE_SIZE))
  const exportTransactions = async () => {
    setExporting(true)
    setExportError('')
    try {
      const XLSX = await import('xlsx')
      const allTransactions: VendorPortalTransaction[] = []
      for (let offset = 0; ; offset += VENDOR_TRANSACTION_PAGE_SIZE) {
        const batch = await queryClient.fetchQuery({
          ...vendorTransactionsQueryOptions(vendorId, from, to, offset),
          staleTime: 0,
        })
        allTransactions.push(...batch)
        if (batch.length < VENDOR_TRANSACTION_PAGE_SIZE) break
      }
      const rows = allTransactions.map(tx => ({
        Date: new Date(tx.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        Student: tx.studentName || 'Student',
        Phone: tx.studentPhone || '',
        Offer: tx.offerTitle || '',
        Type: tx.source === 'redemption' ? 'Coupon redemption' : 'Transaction',
        'Bill amount': tx.totalAmount,
        Discount: tx.discountAmount,
        'Amount paid': tx.finalAmount,
        Status: tx.status,
      }))
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows, { header: ['Date', 'Student', 'Phone', 'Offer', 'Type', 'Bill amount', 'Discount', 'Amount paid', 'Status'] }), 'Transactions')
      XLSX.writeFile(workbook, `kouponly-transactions-${new Date().toISOString().slice(0, 10)}.xlsx`)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Could not export transactions.')
    } finally {
      setExporting(false)
    }
  }
  if (query.isLoading) return <Loading />
  if (query.isError) return <ErrorPanel message="Transactions could not be loaded. Check your connection and try again." onRetry={() => void query.refetch()} />
  return <section className="min-w-0 space-y-4"><div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"><div><h2 className="m-0 text-2xl font-bold">Transaction history</h2><p className="mb-0 mt-1 text-sm text-muted-foreground">All transactions for your vendor account, newest first.</p></div><div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap"><label className="grid min-w-0 gap-1 text-xs text-muted-foreground">From<input type="date" value={from} max={to || undefined} onChange={e => { setFrom(e.target.value); setPage(0) }} className="min-w-0 w-full rounded-md border bg-white px-2 py-1.5" /></label><label className="grid min-w-0 gap-1 text-xs text-muted-foreground">To<input type="date" value={to} min={from || undefined} onChange={e => { setTo(e.target.value); setPage(0) }} className="min-w-0 w-full rounded-md border bg-white px-2 py-1.5" /></label>{(from || to) && <button onClick={() => { setFrom(''); setTo(''); setPage(0) }} className="min-h-10 px-2 text-sm underline">Clear</button>}<button type="button" disabled={exporting} onClick={() => void exportTransactions()} className="inline-flex h-10 items-center justify-center rounded-md border bg-white px-3 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"><Download className="mr-2 size-4" />{exporting ? 'Exporting…' : 'Export Excel'}</button></div></div>{exportError && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{exportError}</p>}
    <div className="space-y-3 lg:hidden">{query.data?.map(tx => <article key={tx.id} className="rounded-xl border bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="m-0 truncate font-semibold">{tx.studentName || 'Student'}</p><p className="mb-0 mt-1 text-xs text-muted-foreground">{new Date(tx.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-xs ${tx.status === 'completed' ? 'bg-green-100 text-green-800' : tx.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-700'}`}>{tx.status}</span></div><p className="mb-0 mt-3 truncate text-sm text-muted-foreground">{tx.offerTitle || '—'}{tx.studentPhone ? ` · ${tx.studentPhone}` : ''}</p><div className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-sm"><div><p className="m-0 text-xs text-muted-foreground">Bill amount</p><p className="mb-0 mt-1 font-medium">{money(tx.totalAmount)}</p></div><div><p className="m-0 text-xs text-muted-foreground">Discount</p><p className="mb-0 mt-1 font-medium">{money(tx.discountAmount)}</p></div><div><p className="m-0 text-xs text-muted-foreground">Amount paid</p><p className="mb-0 mt-1 font-semibold">{money(tx.finalAmount)}</p></div></div></article>)}{!query.data?.length && <p className="rounded-xl border bg-white px-4 py-12 text-center text-sm text-muted-foreground">No transactions found for this period.</p>}</div>
    <div className="hidden overflow-hidden rounded-xl border bg-white shadow-sm lg:block"><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="border-b bg-gray-50 text-muted-foreground"><tr>{['Date', 'Student', 'Offer', 'Bill amount', 'Discount', 'Amount paid', 'Status'].map(label => <th key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y">{query.data?.map(tx => <tr key={tx.id}><td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{new Date(tx.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td><td className="px-4 py-3">{tx.studentName || 'Student'}{tx.studentPhone && <span className="block text-xs text-muted-foreground">{tx.studentPhone}</span>}</td><td className="px-4 py-3">{tx.offerTitle || '—'}</td><td className="px-4 py-3">{money(tx.totalAmount)}</td><td className="px-4 py-3">{money(tx.discountAmount)}</td><td className="px-4 py-3 font-semibold">{money(tx.finalAmount)}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs ${tx.status === 'completed' ? 'bg-green-100 text-green-800' : tx.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-700'}`}>{tx.status}</span></td></tr>)}</tbody></table></div></div><footer className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 text-sm text-muted-foreground"><span>{query.data?.length ? page * VENDOR_TRANSACTION_PAGE_SIZE + 1 : 0}–{page * VENDOR_TRANSACTION_PAGE_SIZE + (query.data?.length ?? 0)} records</span><div className="flex gap-2"><button disabled={page === 0} onClick={() => setPage(value => value - 1)} className="min-h-10 rounded-md border px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={(query.data?.length ?? 0) < VENDOR_TRANSACTION_PAGE_SIZE} onClick={() => setPage(value => value + 1)} className="min-h-10 rounded-md border px-3 py-1.5 disabled:opacity-40">Next</button></div></footer></section>
}

function ProfilePage({ vendorId }: { vendorId: string }) {
  const query = useQuery(vendorQueryOptions(vendorId))
  const entries = useMemo(() => query.data ? [['Username', query.data.username], ['Email', query.data.email], ['Phone', query.data.phoneNumber], ['Website', query.data.website], ['Status', query.data.status], ['Business type', query.data.vendorType], ['Category', query.data.mainCategory], ['Address', query.data.address]] as const : [], [query.data])
  if (query.isLoading) return <Loading />
  if (query.isError) return <ErrorPanel message="Business profile could not be loaded." onRetry={() => void query.refetch()} />
  if (!query.data) return <p className="rounded-xl border bg-white p-6 text-sm text-muted-foreground">Business profile not found.</p>
  return <section className="space-y-5"><div><h2 className="m-0 text-2xl font-bold">Business profile</h2><p className="mb-0 mt-1 text-sm text-muted-foreground">Profile information visible to your vendor account.</p></div><div className="flex items-center gap-4 rounded-xl border bg-white p-5 shadow-sm">{query.data.profilePicture ? <img className="size-16 rounded-xl border object-cover" src={query.data.profilePicture} alt="Business logo" /> : <div className="flex size-16 items-center justify-center rounded-xl bg-green-50 text-green-700"><Building2 /></div>}<div><h3 className="m-0 text-lg font-bold">{query.data.name || 'Vendor'}</h3><p className="mb-0 mt-1 text-sm text-muted-foreground">Read-only business details</p></div></div><div className="grid gap-3 sm:grid-cols-2">{entries.map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-4"><p className="m-0 text-xs text-muted-foreground">{label}</p><p className="mb-0 mt-1 break-words text-sm font-medium">{value || '—'}</p></div>)}</div></section>
}

function OffersPage({ vendorId, queryClient }: { vendorId: string; queryClient: QueryClient }) {
  const query = useQuery(vendorQueryOptions(vendorId))
  const [badgeLabels, setBadgeLabels] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState('')
  if (query.isLoading) return <Loading />
  if (query.isError) return <ErrorPanel message="Offers could not be loaded." onRetry={() => void query.refetch()} />
  const offers = query.data?.offers ?? []
  const save = async (offerId: string, label: string) => {
    setSaving(offerId)
    setError('')
    try {
      const { error: saveError } = await supabase.rpc('couponly_vendor_set_offer_badge_label', { p_offer_id: offerId, p_badge_label: label.trim() || null })
      if (saveError) throw saveError
      await queryClient.invalidateQueries({ queryKey: vendorQueryOptions(vendorId).queryKey })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Badge text could not be saved.')
    } finally {
      setSaving(null)
    }
  }
  return <section className="space-y-5"><div><h2 className="m-0 text-2xl font-bold">Offers</h2><p className="mb-0 mt-1 text-sm text-muted-foreground">Set the text shown on each offer’s green badge in the mobile app.</p></div>{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}{offers.map((offer, index) => <form key={offer.id ?? index} onSubmit={event => { event.preventDefault(); if (offer.id) void save(offer.id, badgeLabels[offer.id] ?? offer.badgeLabel ?? '') }} className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4 shadow-sm"><div className="min-w-0 flex-1"><h3 className="m-0 font-semibold">{offer.titleEn}</h3><label htmlFor={`vendor-badge-${offer.id ?? index}`} className="mt-3 block text-sm font-medium">Mobile badge text</label><input id={`vendor-badge-${offer.id ?? index}`} maxLength={60} value={offer.id ? badgeLabels[offer.id] ?? offer.badgeLabel ?? '' : ''} onChange={event => offer.id && setBadgeLabels(current => ({ ...current, [offer.id!]: event.target.value }))} placeholder="e.g. 50% OFF TOTAL BILL" className="mt-1 h-10 w-full rounded-md border px-3 text-sm"/><p className="mb-0 mt-1 text-xs text-muted-foreground">Leave blank to generate it from the discount.</p></div><button type="submit" disabled={!offer.id || saving !== null} className="h-10 rounded-md bg-green-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{saving === offer.id ? 'Saving…' : 'Save'}</button></form>)}{offers.length === 0 && <p className="rounded-xl border bg-white p-6 text-sm text-muted-foreground">No offers found.</p>}</section>
}

function Loading() { return <div className="flex h-64 items-center justify-center gap-2 text-sm text-muted-foreground"><Clock3 className="size-4 animate-pulse" />Loading your data…</div> }
function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) { return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{message}<button className="ml-2 underline" onClick={onRetry}>Try again</button></div> }
function money(value: unknown) { return `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` }
function count(value: unknown) { return Number(value || 0).toLocaleString('en-IN') }
