# Hyperlocal MVP — Milestone 1

Expo React Native starter for email OTP sign-in, an authenticated home screen, and user-triggered foreground location permission.

## Stack
- Expo SDK 54 / React Native
- Supabase Auth + Postgres
- Expo Location
- AsyncStorage for persisted auth sessions

## Supabase
Project URL: https://lcaeyihygysnmepghdud.supabase.co

The app uses the Supabase **publishable** key in `App.js`. Publishable keys are intended for client apps. Never add a Supabase service-role or secret key to this repository.

Tables created in the project:
- `public.users`
- `public.local_posts`
- `public.favor_requests`
- `public.messages`

RLS is enabled on all four tables. Location is requested only after the user taps **Enable my location**. Coordinates are saved to the signed-in user's own `public.users` row.

## Run in Expo Snack on Android
1. Open https://snack.expo.dev/
2. Choose **Import** / **Import from GitHub** and enter https://github.com/Aspmodders1/hyperlocal-mvp
3. Wait for dependencies to install, then open the project in Expo Go.
4. In Supabase Dashboard → Authentication → Email Templates, make sure the sign-in template contains the OTP token placeholder `{{ .Token }}` if you want users to enter a six-digit code.
5. Test with an email inbox you can access.

## Notes
- This milestone uses email OTP. Real phone-number SMS OTP requires an SMS provider and may not be free.
- Do not store a service-role key in Expo Snack or GitHub.
- GPS coordinates are sensitive. This starter writes them only after explicit permission and button tap.
- Map/feed, media upload, favour acceptance, chat and ratings are planned for later milestones.
