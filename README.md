# Hyperlocal MVP — Milestones 1 & 2

Expo React Native starter with Supabase email/password authentication, user profile setup, optional foreground location, and a nearby community posts feed.

## Stack
- Expo SDK 54 / React Native
- Supabase Auth + Postgres
- Expo Location
- AsyncStorage for persisted auth sessions

## Authentication
- Create an account with email + password.
- Sign in with email + password.
- Password must contain at least 8 characters.
- If Supabase email confirmation is enabled, a new account must confirm its email before its first sign-in. Existing confirmed users can sign in with their password.
- Email OTP is not required for the app flow.

## Milestone 2 feed
- Reads active posts from `public.local_posts`.
- If the user enables GPS, feed displays posts within 10 km, nearest first.
- Without GPS, feed displays the latest active posts.
- Signed-in users can publish a text post with title, description and category.
- Publishing requires location permission; posts are visible to authenticated users under existing RLS policies.
- This milestone does not yet include image uploads, maps, favour acceptance or chat.

## Supabase
Project URL: https://lcaeyihygysnmepghdud.supabase.co

The app uses the Supabase **publishable** key in `App.js`. Publishable keys are intended for client apps. Never add a Supabase service-role or secret key to this repository.

Tables used:
- `public.users`
- `public.local_posts`

Other planned tables:
- `public.favor_requests`
- `public.messages`

RLS is enabled. Users can manage their own profile and posts; authenticated users can read active local posts. GPS is requested only after the user taps the location button.

## Run in Expo Snack on Android
1. Open https://snack.expo.dev/
2. Create a blank Expo SDK 54 project.
3. Paste the repository's `App.js` into Snack.
4. Add the dependencies listed in `package.json`.
5. Open in Expo Go and test account creation, password login, GPS permission and post publishing.

## Notes
- SMS login requires an SMS provider and is not configured.
- Location is sensitive; this app requests foreground location only after an explicit tap.
- Nearby filtering currently uses straight-line distance on the device after fetching up to 100 active posts. For larger scale, use a server-side geo query.
