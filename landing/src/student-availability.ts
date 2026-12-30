declare const __KOUPONLY_ANDROID_AVAILABLE__: boolean
declare const __KOUPONLY_IOS_AVAILABLE__: boolean

export function getStudentAction() {
  if (typeof window === 'undefined') return { href: '/download', label: 'Get the app' }
  const iosDevice =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const available = iosDevice
    ? __KOUPONLY_IOS_AVAILABLE__
    : __KOUPONLY_ANDROID_AVAILABLE__

  return available
    ? { href: '/download', label: 'Get the app' }
    : { href: '/waitlist', label: 'Join the waitlist' }
}
