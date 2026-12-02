# Kouponly Mobile

Expo SDK 58 implementation of the Kouponly web experience for iOS and Android. The iOS app requires iOS 16.4 or later.

## Run

```bash
npm install
npm run ios
# or
npm run android
```

The app uses native Liquid Glass for navigation surfaces when the iOS 26 API is available. Older iOS versions and Android use a translucent blur fallback. Supabase owns signed-in account data and coupon receipts. AsyncStorage holds account-specific caches, offline save queues, and guest activity.

## Verify

```bash
npm run typecheck
npm test
npx expo install --check
```

Maestro journeys are stored under `.maestro/` and require a simulator/device with the app installed.
