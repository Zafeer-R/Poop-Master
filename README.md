# POOP-MASTER

Gamified house management app for 5 roommates and 2 cats.

## Current Scope

Phase 1 sets up the Expo React Native app shell only. Chore submission, voting, scheduled duty logic, notifications, and scoring flows are intentionally left for later phases.

## Requirements

- Node.js
- npm
- Expo-compatible iOS, Android, or web runtime
- Supabase project with the migrations in `supabase/migrations`

## Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy environment variables:

   ```sh
   cp .env.example .env
   ```

3. Fill in:

   ```sh
   EXPO_PUBLIC_SUPABASE_URL=
   EXPO_PUBLIC_SUPABASE_ANON_KEY=
   ```

4. Start the app:

   ```sh
   npm run start
   ```

## Scripts

- `npm run start` starts Expo.
- `npm run ios` starts Expo for iOS.
- `npm run android` starts Expo for Android.
- `npm run web` starts Expo for web.
- `npm run typecheck` runs TypeScript without emitting files.
- `npm run lint` runs ESLint.
- `npm run test` runs Jest.

## Scoring Rule

Pet Duty and House Duty points are separate systems. Do not combine them for rankings, waivers, penalties, monthly winners, or any scoring logic.
