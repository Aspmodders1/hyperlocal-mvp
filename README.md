# Hyperlocal MVP — Milestones 1–5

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

## Milestone 5 — Private 1-on-1 chat and ratings
- Accepting a favor request opens a private chat between the requester and the accepted helper.
- Chat history is stored in `public.messages` with `favor_request_id`; live updates use Supabase Realtime.
- RLS permits direct chat reads/writes only for the requester and the accepted helper on that exact accepted/completed request. Local broadcasts remain separate and keep their 10 km visibility rule.
- Once a request is completed, both participants can submit one 1–5 star rating for the other participant.
- `public.favor_ratings` stores ratings; `public.get_user_rating(user_id)` returns only the average and count for profile display.
- The chat header displays the other participant's profile average rating.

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
- Broadcast and 1-on-1 chat messages currently support text only. Media upload and push notifications are not implemented.
- Do not treat a user-entered request pin as proof of the user's current location; receiving radius is calculated from the recipient's saved GPS coordinates.


## Build an installable Android APK (GitHub Actions + EAS)

1. Create an Expo access token in your Expo account.
2. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**.
3. Set the secret name to `EXPO_TOKEN` and paste the token as its value. Never commit the token.
4. Open **Actions → Android Preview APK → Run workflow**.
5. Open the workflow run logs. The EAS CLI prints the build details URL; open it on your phone and tap the APK download/install link.

The workflow validates the Expo config and Android JavaScript bundle, then creates/links the EAS project (if needed) and requests an internal-distribution APK. The APK is built on EAS cloud builders, not on your phone. EAS free-plan build limits apply.

If the EAS project is not yet linked, the first workflow run uses the account associated with `EXPO_TOKEN` to initialize it. Keep the generated Expo project linked to this repository for subsequent builds.


## Social feed and Karmic Coins update

- Photo and video posts use the existing `community-media` Storage bucket (20 MB limit); videos can be recorded from the in-app camera flow.
- Tap a post photo/video to open the full-screen media viewer.
- Posts support persistent likes, share tracking, and Karmic Coin tips.
- `local_post_likes` and `local_post_shares` store feed engagement.
- `karmic_coin_wallets`, `karmic_coin_ledger`, and `karmic_coin_transfers` provide an RLS-protected wallet, monthly 1,500-coin grant, and atomic post-owner tips.
- Monthly grants are idempotent per Asia/Kolkata calendar month. Coin transfers validate the sender, recipient/post ownership, and available balance inside a database trigger.
- Coin pack prices are displayed in the app (including 1,000 coins for ₹20), but checkout is intentionally not enabled until a payment provider and server-side payment verification webhook are configured. The app never credits purchased coins from a client-side button.
- Existing favor requests, 10 km acceptance, map, chat, dual completion, ratings, notifications, and report/block schema are retained.
