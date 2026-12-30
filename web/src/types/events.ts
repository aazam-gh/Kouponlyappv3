
export interface StudentEvent {
    id: string
    titleEn: string
    descriptionEn?: string
    venueLatitude?: number | null
    venueLongitude?: number | null
    locationEn?: string
    imageUrl?: string
    link?: string
    vendorId?: string
    category?: string
    endsAt?: Date | string | null
    startsAt?: Date | string | null
    isActive: boolean
    createdAt?: string
    updatedAt?: string
}

export interface EventsConfig {
    lastUpdated: string
    events: StudentEvent[]
}
