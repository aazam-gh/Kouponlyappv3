import { useEffect, useRef, useState } from 'react'
import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import {
    ArrowLeft,
    CalendarDays,
    Image as ImageIcon,
    Loader2,
    Plus,
    Trash2,
    Upload,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'
import { loadEventAdmin, saveEventRows, deleteEventRow, uploadEventBanner, deleteEventBanner, localEvents } from '@/lib/event-admin'
import { cn } from '@/lib/utils'
import type { StudentEvent } from '@/types/events'
import { logAdminRead } from '@/lib/admin-read-logging'

export const Route = createLazyFileRoute('/admin/cms/events/')({
    component: EventsManagement,
})

function createBlankEvent(): StudentEvent {
    const id = `event_${Math.random().toString(36).slice(2, 11)}`
    return {
        id,
        titleEn: '',
        descriptionEn: '',
        locationEn: '',
        imageUrl: '',
        link: '',
        vendorId: '',
        category: 'Activity',
        startsAt: null,
        endsAt: null,
        isActive: false,
    }
}

function toDateTimeInput(value: StudentEvent['startsAt']) {
    if (!value) return ''
    let date: Date

    if (value instanceof Date) {
        date = value
    } else if (typeof value === 'string') {
        date = new Date(value)
    } else {
        return ''
    }

    if (Number.isNaN(date.getTime())) return ''

    return new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 16)
}

function normalizeEventForWrite(event: StudentEvent) {
    const now = new Date().toISOString()
    const toIso = (value: StudentEvent['startsAt']) => {
        if (!value) return null
        const date = new Date(value)
        return Number.isNaN(date.getTime()) ? null : date.toISOString()
    }

    return {
        ...event,
        id: event.id,
        vendorId: event.vendorId || '',
        category: event.category || 'Activity',
        endsAt: toIso(event.endsAt),
        titleEn: event.titleEn.trim(),
        descriptionEn: event.descriptionEn?.trim() || '',
        locationEn: event.locationEn?.trim() || '',
        imageUrl: event.imageUrl || '',
        link: event.link?.trim() || '',
        startsAt: toIso(event.startsAt),
        isActive: event.isActive !== false,
        createdAt: event.createdAt || now,
        updatedAt: now,
    } satisfies StudentEvent
}

function eventSignature(event: StudentEvent) {
    const { createdAt: _created, updatedAt: _updated, ...fields } = normalizeEventForWrite(event)
    return JSON.stringify(fields)
}

function EventsManagement() {
    const navigate = useNavigate()
    const savedSignatures = useRef(new Map<string, string>())
    const [events, setEvents] = useState<StudentEvent[]>([])
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [vendors, setVendors] = useState<{ id: string; name: string }[]>([])
    const [metrics, setMetrics] = useState<Record<string, { registrations: number; attendances: number; photos: number }>>({})
    const [metricsUnavailable, setMetricsUnavailable] = useState(false)
    const [lastUpdated, setLastUpdated] = useState('')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [uploading, setUploading] = useState<string | null>(null)
    const [activeEventId, setActiveEventId] = useState<string | null>(null)
    const [pendingDeletions, setPendingDeletions] = useState<string[]>([])
    const fileInputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        fetchEvents()
    }, [])

    const fetchEvents = async () => {
        setLoading(true)
        try {
            const { events: data, vendors, metrics, metricsError } = await loadEventAdmin()
            setMetricsUnavailable(metricsError)
            if (!metricsError) {
                setMetrics(Object.fromEntries(metrics.map(row => [
                    row.event_id, { registrations: Number(row.registrations), attendances: Number(row.attendances), photos: Number(row.photos) },
                ])))
            }
            setVendors(vendors)
            const nextEvents = (data || []).map(row => ({ ...row.payload, id: row.id, titleEn: row.title, descriptionEn: row.description || row.payload?.descriptionEn || '', locationEn: row.location || row.payload?.locationEn || '', venueLatitude: row.venue_latitude ?? null, venueLongitude: row.venue_longitude ?? null, vendorId: row.vendor_id || '', category: row.category || 'Activity', endsAt: row.ends_at, imageUrl: row.image_path || '', link: row.payload?.link || '', startsAt: row.starts_at, isActive: row.published, createdAt: row.payload?.createdAt, updatedAt: row.payload?.updatedAt })) as StudentEvent[]

            logAdminRead('cms-events', {
                docsFetched: nextEvents.length,
                docsDisplayed: nextEvents.length,
                note: 'expected-small-managed-list',
            })

            savedSignatures.current = new Map(nextEvents.map(event => [event.id, eventSignature(event)]))
            setEvents(nextEvents)
            setSelectedId(current => nextEvents.some(event => event.id === current) ? current : nextEvents[0]?.id ?? null)
            setLastUpdated(nextEvents.reduce((latest, event) => event.updatedAt && event.updatedAt > latest ? event.updatedAt : latest, ''))
        } catch (error) {
            console.error('Error fetching events:', error)
            toast.error('Failed to load events')
        } finally {
            setLoading(false)
        }
    }

    const saveEvents = async (updatedEvents: StudentEvent[]) => {
        const changed = updatedEvents.filter(event => savedSignatures.current.get(event.id) !== eventSignature(event))
        if (!changed.length) { toast.info('No changes to save'); return }
        const normalized = changed.map(normalizeEventForWrite)
        const now = new Date().toISOString()
        const invalid = normalized.find(event => !event.titleEn || event.isActive && (
            !event.vendorId || !event.locationEn || !event.descriptionEn ||
            !event.startsAt || !event.endsAt || new Date(event.endsAt).getTime() <= new Date(event.startsAt).getTime()
        ))
        if (invalid) {
            toast.error('Every event needs a title. Published events also need a vendor, location, description and an end time after the start.')
            return
        }

        setSaving(true)
        try {
            await saveEventRows(normalized.map(event => ({ id: event.id, title: event.titleEn, starts_at: event.startsAt, ends_at: event.endsAt, vendor_id: event.vendorId || null, category: event.category, location: event.locationEn, venue_latitude: event.venueLatitude ?? null, venue_longitude: event.venueLongitude ?? null, description: event.descriptionEn, image_path: event.imageUrl, published: event.isActive, payload: event })))
            if (pendingDeletions.length > 0) {
                await Promise.all(pendingDeletions.map(async (url) => {
                    try {
                        await deleteEventBanner(url)
                    } catch (error) {
                        console.error('Failed to delete event image:', url, error)
                    }
                }))
                setPendingDeletions([])
            }

            normalized.forEach(event => savedSignatures.current.set(event.id, eventSignature(event)))
            const saved = new Map(normalized.map(event => [event.id, event]))
            setEvents(current => current.map(event => saved.get(event.id) ?? event))
            setLastUpdated(now)
            toast.success('Events saved successfully')
        } catch (error) {
            console.error('Error saving events:', error)
            toast.error('Failed to save events')
        } finally {
            setSaving(false)
        }
    }

    const updateEvent = (eventId: string, updates: Partial<StudentEvent>) => {
        setEvents(events.map((event) => event.id === eventId ? { ...event, ...updates } : event))
    }

    const refreshMetrics = async () => {
        try {
            const { metrics: latest, metricsError } = await loadEventAdmin()
            setMetricsUnavailable(metricsError)
            if (!metricsError) setMetrics(Object.fromEntries(latest.map(row => [row.event_id, {
                registrations: Number(row.registrations), attendances: Number(row.attendances), photos: Number(row.photos),
            }])))
        } catch { toast.error('Could not refresh event activity') }
    }

    const addEvent = () => {
        const event = createBlankEvent()
        setEvents((current) => [...current, event])
        setSelectedId(event.id)
    }

    const deleteEvent = async (event: StudentEvent) => {
        if (!confirm(`Permanently delete ${event.titleEn || 'this event'} and all its registrations, attendance, reflections and photos?`)) return

        try {
            const cleaned = savedSignatures.current.has(event.id) ? await deleteEventRow(event.id) : true
            if (event.imageUrl) {
                try {
                    await deleteEventBanner(event.imageUrl)
                } catch (error) {
                    console.error('Failed to delete event image:', event.imageUrl, error)
                }
            }
            const remainingEvents = events.filter((item) => item.id !== event.id)
            savedSignatures.current.delete(event.id)
            setEvents(remainingEvents)
            setSelectedId(remainingEvents[0]?.id ?? null)
            if (cleaned) toast.success('Event deleted')
            else toast.warning('Event deleted. Photo storage cleanup needs attention.')
        } catch (error) {
            console.error('Error deleting event:', error)
            toast.error('Failed to delete event')
        }
    }

    const triggerUpload = (eventId: string) => {
        setActiveEventId(eventId)
        fileInputRef.current?.click()
    }

    const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file || !activeEventId) return

        setUploading(activeEventId)
        try {
            const downloadURL = await uploadEventBanner(
                `events/${activeEventId}/${Date.now()}_${file.name}`,
                file
            )

            const currentEvent = events.find((event) => event.id === activeEventId)
            if (currentEvent?.imageUrl) {
                setPendingDeletions((current) => [...current, currentEvent.imageUrl!])
            }

            updateEvent(activeEventId, { imageUrl: downloadURL })
            toast.success('Event image uploaded')
        } catch (error) {
            console.error('Error uploading event image:', error)
            toast.error('Failed to upload image')
        } finally {
            setUploading(null)
            e.target.value = ''
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
            </div>
        )
    }

    return (
        <div className="p-4 sm:p-8 space-y-8 max-w-6xl mx-auto font-sans bg-white min-h-screen">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-xl bg-gray-100 hover:bg-gray-200"
                        onClick={() => navigate({ to: '/admin/cms' })}
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                            <CalendarDays className="w-5 h-5" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight">Kouponly Events</h1>
                            {localEvents && <p className="text-xs font-semibold text-amber-700">Local sandbox · no live changes</p>}
                            <p className="text-xs text-gray-500 font-medium">{events.length} event{events.length !== 1 ? 's' : ''} configured</p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="text-right hidden sm:block">
                        <p className="text-xs text-gray-400 font-medium">Last Updated</p>
                        <p className="text-sm font-bold text-gray-900">
                            {lastUpdated ? new Date(lastUpdated).toLocaleString() : 'Never'}
                        </p>
                    </div>
                    <Button
                        onClick={() => saveEvents(events)}
                        disabled={saving}
                        className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl px-6 h-10 font-bold shadow-md shadow-purple-200 transition-all"
                    >
                        {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                        Save All Changes
                    </Button>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-4">
                <div>
                    <h2 className="text-lg font-bold text-gray-900">Mobile Event Feed</h2>
                    <p className="text-sm text-gray-500">Publish events for discovery and attendance in the mobile app.</p>
                </div>
                <Button
                    onClick={addEvent}
                    className="inline-flex items-center justify-center bg-[#F8F9F9] hover:bg-gray-100 text-gray-900 border border-gray-100 rounded-xl px-5 h-10 gap-2 font-bold text-sm shadow-sm transition-all"
                    variant="outline"
                >
                    <Plus className="w-4 h-4 text-purple-600" />
                    Add Event
                </Button>
                <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept="image/*"
                    onChange={onFileChange}
                />
            </div>

            {events.length > 0 && <section aria-label="Select event" className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
                <h3 className="text-sm font-semibold text-gray-700">Event library</h3>
                <div className="flex flex-wrap gap-2">
                    {events.map(event => <button key={event.id} type="button" aria-pressed={selectedId === event.id}
                        onClick={() => setSelectedId(event.id)}
                        className={cn('rounded-xl border px-4 py-2 text-left text-sm transition-colors',
                            selectedId === event.id ? 'border-green-600 bg-green-50 text-green-900' : 'border-gray-200 hover:bg-gray-50')}>
                        <span className="block font-semibold">{event.titleEn || 'Untitled draft'}</span>
                        <span className="text-xs text-gray-500">{event.isActive ? 'Published' : 'Draft'}</span>
                    </button>)}
                </div>
            </section>}
            <div className="grid grid-cols-1 gap-5">
                {events.filter(event => event.id === selectedId).map((event) => (
                    <div key={event.id} className="bg-[#F8F9F9] rounded-2xl p-6 border border-gray-100 shadow-sm">
                        <div className="flex flex-col xl:flex-row gap-6">
                            <button
                                type="button"
                                onClick={() => triggerUpload(event.id)}
                                className="relative w-full xl:w-56 h-40 rounded-2xl overflow-hidden bg-white border-2 border-dashed border-gray-200 hover:border-purple-400 transition-all flex items-center justify-center group"
                            >
                                {event.imageUrl ? (
                                    <img src={event.imageUrl} alt={event.titleEn || 'Event'} className="w-full h-full object-cover" />
                                ) : (
                                    <div className="flex flex-col items-center gap-2 text-gray-300">
                                        <ImageIcon className="w-8 h-8" />
                                        <span className="text-xs font-bold">Event Image</span>
                                    </div>
                                )}
                                {uploading === event.id && (
                                    <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                                        <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
                                    </div>
                                )}
                                <div className="absolute bottom-3 right-3 bg-white/95 rounded-full px-3 py-1.5 text-[10px] font-bold text-gray-700 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                                    <Upload className="w-3 h-3" />
                                    Change
                                </div>
                            </button>

                            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider ml-1">Event title</Label>
                                    <Input
                                        value={event.titleEn}
                                        onChange={(e) => updateEvent(event.id, { titleEn: e.target.value })}
                                        placeholder="Campus Night Market"
                                        className="bg-white border-gray-100 h-11 rounded-xl"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider ml-1">Description</Label>
                                    <Textarea
                                        value={event.descriptionEn || ''}
                                        onChange={(e) => updateEvent(event.id, { descriptionEn: e.target.value })}
                                        placeholder="Brief event description"
                                        className="bg-white border-gray-100 min-h-24 rounded-xl resize-none"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider ml-1">Location</Label>
                                    <Input
                                        value={event.locationEn || ''}
                                        onChange={(e) => updateEvent(event.id, { locationEn: e.target.value })}
                                        placeholder="Education City"
                                        className="bg-white border-gray-100 h-11 rounded-xl"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    {(['venueLatitude', 'venueLongitude'] as const).map((field) => <div key={field} className="space-y-2">
                                        <Label>{field === 'venueLatitude' ? 'Venue latitude' : 'Venue longitude'}</Label>
                                        <Input type="number" step="any" value={event[field] ?? ''} placeholder={field === 'venueLatitude' ? '25.28691' : '51.52774'}
                                            onChange={e => updateEvent(event.id, { [field]: e.target.value === '' ? null : Number(e.target.value) })}/>
                                    </div>)}
                                    <p className="col-span-2 text-xs text-gray-500">Enter the exact branch coordinates to enable attendance check-in.</p>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider ml-1">Start Date</Label>
                                    <Input
                                        type="datetime-local"
                                        value={toDateTimeInput(event.startsAt)}
                                        onChange={(e) => updateEvent(event.id, { startsAt: e.target.value ? new Date(e.target.value + '+03:00') : null })}
                                        className="bg-white border-gray-100 h-11 rounded-xl"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor={`vendor-${event.id}`}>Hosting vendor</Label>
                                    <select id={`vendor-${event.id}`} value={event.vendorId || ''} onChange={e => updateEvent(event.id, { vendorId: e.target.value })} className="w-full bg-white border border-gray-200 h-11 rounded-xl px-3">
                                        <option value="">Select a vendor</option>
                                        {vendors.map(vendor => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor={`category-${event.id}`}>Category</Label>
                                    <select id={`category-${event.id}`} value={event.category || 'Activity'} onChange={e => updateEvent(event.id, { category: e.target.value })} className="w-full bg-white border border-gray-200 h-11 rounded-xl px-3">
                                        {['Activity', 'Board games', 'Pottery', 'Staycation', 'Trip', 'Food', 'Workshop', 'Other'].map(category => <option key={category}>{category}</option>)}
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor={`end-${event.id}`}>End date and time</Label>
                                    <Input id={`end-${event.id}`} type="datetime-local" value={toDateTimeInput(event.endsAt)} onChange={e => updateEvent(event.id, { endsAt: e.target.value ? new Date(e.target.value + '+03:00') : null })} className="bg-white border-gray-100 h-11 rounded-xl" />
                                </div>
                                <p className="text-xs text-gray-500 md:col-span-2">Times use Qatar time (UTC+03:00).</p>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider ml-1">External Link</Label>
                                    <Input
                                        value={event.link || ''}
                                        onChange={(e) => updateEvent(event.id, { link: e.target.value })}
                                        placeholder="https://..."
                                        className="bg-white border-gray-100 h-11 rounded-xl"
                                    />
                                </div>
                            </div>
                        </div>

                        <details className="mt-5">
                            <summary className="cursor-pointer text-sm font-semibold text-gray-700">Mobile banner preview</summary>
                            <div className="relative mt-3 min-h-36 max-w-md overflow-hidden rounded-2xl bg-slate-800 p-4 text-white">
                                {event.imageUrl && <img src={event.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
                                <div className="relative flex min-h-28 flex-col items-start justify-end gap-1">
                                    <span className="rounded-full bg-white/20 px-2 py-1 text-xs font-semibold">{event.category || 'Activity'}</span>
                                    <p className="text-lg font-bold">{event.titleEn || 'Event title'}</p>
                                    <p className="text-xs text-white/90">{vendors.find(vendor => vendor.id === event.vendorId)?.name || 'Hosting vendor'} · {event.locationEn || 'Location'}</p>
                                    <p className="text-xs text-white/80">{event.startsAt ? new Date(event.startsAt).toLocaleString() : 'Date and time'}</p>
                                </div>
                            </div>
                        </details>

                        <div className="mt-5 rounded-xl border border-gray-200 bg-white p-4">
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-xs font-semibold text-gray-500">Event activity</p>
                                <Button variant="outline" size="sm" onClick={() => void refreshMetrics()}>Refresh activity</Button>
                            </div>
                            {metricsUnavailable ? (
                                <p className="mt-2 text-sm text-gray-500">Activity totals are unavailable.</p>
                            ) : (
                                <div className="mt-2 grid grid-cols-3 gap-3">
                                    {(['registrations', 'attendances', 'photos'] as const).map(key => (
                                        <div key={key}>
                                            <p className="text-lg font-bold text-gray-900">{metrics[event.id]?.[key] ?? 0}</p>
                                            <p className="text-xs capitalize text-gray-500">{key}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-5 mt-5 border-t border-gray-200/70">
                            <button
                                type="button"
                                aria-pressed={event.isActive}
                                onClick={() => updateEvent(event.id, { isActive: !event.isActive })}
                                className="flex items-center gap-3"
                            >
                                <span className={cn(
                                    "w-11 h-6 rounded-full transition-colors relative shadow-inner",
                                    event.isActive ? "bg-sky-500" : "bg-gray-200"
                                )}>
                                    <span className={cn(
                                        "absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all transform shadow-sm",
                                        event.isActive ? "left-5.5" : "left-0.5"
                                    )} />
                                </span>
                                <span className="text-xs font-bold text-gray-600">{event.isActive ? 'Published' : 'Draft'}</span>
                            </button>

                            <div className="flex items-center gap-1.5">
                                <Button
                                    variant="outline"
                                    size="icon"
                                    onClick={() => deleteEvent(event)}
                                    aria-label={`Delete ${event.titleEn || 'event'}`}
                                    className="rounded-xl h-9 w-9 border-gray-100 text-red-400 hover:text-red-600 hover:bg-red-50"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </div>
                ))}

                {events.length === 0 && (
                    <div className="py-20 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center text-gray-400 gap-3">
                        <div className="bg-white p-4 rounded-xl shadow-sm">
                            <CalendarDays className="w-8 h-8 opacity-40 text-sky-600" />
                        </div>
                        <p className="font-bold text-lg text-gray-500">No events configured</p>
                        <p className="text-sm">Create the first event for the mobile home and events screens.</p>
                    </div>
                )}
            </div>

            <div className="h-20" />
        </div>
    )
}
