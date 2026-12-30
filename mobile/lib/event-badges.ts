type Participation = { status: 'registered' | 'attended'; reflection?: string | null; shared_at?: string | null };
type Photo = { event_id: string; storage_path?: string };

// Badges are derived from persisted actions and remain available across devices.
export function earnedEventBadge(participation: Participation | undefined, photos: Photo[] | undefined, eventId: string) {
  return participation?.status === 'attended' && !!participation.reflection?.trim()
    && !!participation.shared_at && !!photos?.some(photo => photo.event_id === eventId && 'photo:' + photo.storage_path !== participation.reflection);
}
