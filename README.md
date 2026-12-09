# Hyperlocal MVP — Milestones 1–4

Expo React Native app with Supabase email/password authentication, optional foreground location, nearby community feed, interactive map, and local favor requests/broadcasts.

## Stack
- Expo SDK 54 / React Native
- Supabase Auth + Postgres with Row Level Security
- Expo Location
- React Native WebView
- Leaflet + OpenStreetMap tiles

## Authentication
- Create an account and sign in with email + password.
- Password must contain at least 8 characters.
- If Supabase email confirmation is enabled, a new account must confirm its email before first sign-in.

## Milestone 2 — Nearby feed
- Reads active posts from `public.local_posts`.
- With GPS enabled, displays posts within 10 km, nearest first.
- Signed-in users can publish text posts with title, description and category.

## Milestone 3 — Interactive map
- Feed and Map View tabs.
- Active posts with coordinates appear as pins; tapping a pin opens post details.
- Uses Leaflet and OpenStreetMap tiles; internet required.

## Milestone 4 — “Mujhe Yeh Chahiye” and local broadcast
- Create a favor/delivery/help request with title, details, category and mandatory latitude/longitude.
- GPS fills the request coordinates automatically; latitude/longitude can also be entered manually.
- Requests move through `open`, `accepted`, and `completed`.
- Nearby authenticated users can accept an open request. Acceptance is atomic and only one helper can win.
- Requester or accepted helper can mark an accepted request completed.
- Local broadcast messages require and store latitude/longitude.
- Database Row Level Security restricts open requests and broadcasts to users whose saved profile GPS is within 10 km of the post coordinates. Direct message recipients also need to be within 10 km.
- The database checks the radius; this is not just a client-side filter. A user must enable location and have latitude/longitude saved in their profile to receive nearby content.
- Request owners and assigned helpers can still view their own/involved request records.

## Supabase
Project URL: https://lcaeyihygysnmepghdud.supabase.co

The app uses the Supabase publishable key in `App.js`. Never add a service-role or secret key to this repository.

Tables used:
- `public.users`
- `public.local_posts`
- `public.favor_requests`
- `public.messages`

## Run in Expo Snack
1. Open https://snack.expo.dev/
2. Create a blank Expo SDK 54 project.
3. Paste `App.js`.
4. Add dependencies from `package.json`, including `react-native-webview`.
5. Test authentication, GPS, post publishing, map pins, favor creation/acceptance/completion, and local broadcast visibility with two test accounts at different coordinates.

## Current limitations
- Map/feed queries are capped at 100 records.
- GPS-based recipient visibility uses the last location saved to the user's profile; refresh location when moving.
- Broadcast messages currently support text only. Media upload, request chat, and push notifications are not implemented.
- Do not treat a user-entered request pin as proof of the user's current location; receiving radius is calculated from the recipient's saved GPS coordinates.
