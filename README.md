# Hyperlocal MVP — Milestones 1–3

Expo React Native app with Supabase email/password authentication, optional foreground location, a nearby community feed, and an interactive map.

## Stack
- Expo SDK 54 / React Native
- Supabase Auth + Postgres
- Expo Location
- React Native WebView
- Leaflet + OpenStreetMap tiles (free map approach)

## Authentication
- Create an account with email + password.
- Sign in with email + password.
- Password must contain at least 8 characters.
- If Supabase email confirmation is enabled, a new account must confirm its email before its first sign-in.
- Email OTP is not required for the app flow.

## Milestone 2 — Nearby feed
- Reads active posts from `public.local_posts`.
- With GPS enabled, displays posts within 10 km, nearest first.
- Without GPS, displays the latest active posts.
- Signed-in users can publish text posts with a title, description and category.
- Publishing requires location permission.

## Milestone 3 — Interactive map
- Feed and Map View tabs are included.
- Active posts with valid latitude/longitude appear as map pins.
- Tapping a pin opens the post details in the app.
- The user's location is shown with a separate marker after location permission is granted.
- Uses Leaflet and OpenStreetMap tiles; no Google Maps API key is required.
- Internet is required to load the map library and map tiles. OpenStreetMap tile usage is subject to its public tile usage policy; attribution is displayed in the map.

## Supabase
Project URL: https://lcaeyihygysnmepghdud.supabase.co

The app uses the Supabase **publishable** key in `App.js`. Never add a Supabase service-role or secret key to this repository.

Tables used:
- `public.users`
- `public.local_posts`

RLS is enabled. Users can manage their own profile and posts; authenticated users can read active local posts. GPS is requested only after the user taps the location button.

## Run in Expo Snack on Android
1. Open https://snack.expo.dev/
2. Create a blank Expo SDK 54 project.
3. Paste the repository's `App.js` into Snack.
4. Add the dependencies listed in `package.json`, including `react-native-webview`.
5. Open in Expo Go and test password login, GPS permission, post publishing, map pins and pin details.

## Current limitations
- Map pins are only shown for posts that have valid coordinates and are returned by the feed query (maximum 100 active posts).
- Without GPS, the feed shows latest posts, not a strict 10 km radius.
- Image/video uploads, favour acceptance and chat are not implemented yet.
- Nearby filtering currently uses straight-line distance on the device; larger deployments should use a server-side geo query.
