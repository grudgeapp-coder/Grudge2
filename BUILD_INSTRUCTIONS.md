# Grudge App - Local Build Instructions

This guide will help you build the Grudge app locally using your own Expo account.

## Prerequisites

1. **Node.js** (v18 or later) - https://nodejs.org/
2. **Yarn** package manager - `npm install -g yarn`
3. **EAS CLI** - `npm install -g eas-cli`
4. **Expo Account** - Create one at https://expo.dev/signup

## Step 1: Set Up Your Expo Account

```bash
# Login to your Expo account
eas login
```

## Step 2: Set Up the Frontend

```bash
# Navigate to the frontend folder
cd frontend

# Install dependencies
yarn install

# Fix any dependency version mismatches
npx expo install --fix

# Initialize EAS for YOUR account (this will create a new project)
eas init --id [leave blank to create new]

# Or simply run:
eas build:configure
```

When prompted:
- Select **"Create a new project"**
- This links the app to YOUR Expo account, not the previous one

## Step 3: Build Android APK (for testing)

```bash
# Build APK for testing/sideloading
eas build --platform android --profile preview
```

This creates an **.apk** file you can install directly on Android devices.

## Step 4: Build Android AAB (for Play Store)

```bash
# Build AAB for Google Play Store submission
eas build --platform android --profile production
```

This creates an **.aab** file required for Play Store submission.

## Step 5: Download Your Build

After the build completes:
1. Visit the URL shown in the terminal (e.g., `https://expo.dev/accounts/YOUR_USERNAME/projects/grudge/builds/...`)
2. Click **"Download"** to get your .apk or .aab file

---

## Firebase Configuration (Already Included)

The app includes:
- `google-services.json` - Firebase config for Android (FCM push notifications)
- `firebase-adminsdk.json` - Backend service account for sending notifications

**Package Name:** `com.grudge.sports`

If you need to use a different Firebase project:
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project or select existing one
3. Add an Android app with package name `com.grudge.sports`
4. Download the new `google-services.json` and replace the existing one

---

## Backend Deployment

Before building the mobile app, you need to deploy the backend:

### Option A: Deploy to Railway/Render/Fly.io

1. Create account on your preferred platform
2. Create a new Python/FastAPI service
3. Set environment variables (see `backend/.env.example`):
   - `MONGO_URL` - Your MongoDB Atlas connection string
   - `DB_NAME` - Database name (e.g., "grudge")
   - `JWT_SECRET` - A secure random string
   - `FIREBASE_SERVICE_ACCOUNT_JSON` - (Optional) Firebase credentials as JSON string

4. Deploy the `backend` folder
5. Copy your backend URL

### Option B: Use MongoDB Atlas

1. Go to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
2. Create a free cluster
3. Get your connection string
4. Update `backend/.env` with the connection string

### Update Frontend Backend URL

After deploying the backend, update `frontend/.env`:

```
EXPO_PUBLIC_BACKEND_URL=https://your-deployed-backend-url.com
```

---

## Build Profiles Reference

| Profile | Command | Output | Use Case |
|---------|---------|--------|----------|
| preview | `eas build --platform android --profile preview` | .apk | Testing on devices |
| production | `eas build --platform android --profile production` | .aab | Play Store submission |

---

## Troubleshooting

### "Gradle build failed"
- Make sure `newArchEnabled` is set to `false` in `app.json` (already configured)
- Run `npx expo install --fix` to fix dependency versions

### "expo doctor" shows issues
```bash
npx expo-doctor
npx expo install --fix
```

### Build takes too long
- EAS builds typically take 10-20 minutes
- Free tier builds may be queued during peak times

### Push notifications not working
- Ensure `google-services.json` is in the `frontend` folder
- For backend, ensure `firebase-adminsdk.json` is present or `FIREBASE_SERVICE_ACCOUNT_JSON` env var is set

---

## Play Store Submission Checklist

Before submitting to Play Store:

1. ✅ Build .aab file using `eas build --platform android --profile production`
2. ✅ Create Google Play Console account ($25 one-time fee)
3. ✅ Prepare store listing assets:
   - App icon (512x512)
   - Feature graphic (1024x500)
   - Screenshots (phone & tablet)
   - Short description (80 chars)
   - Full description (4000 chars)
4. ✅ Set up app content rating
5. ✅ Configure pricing & distribution
6. ✅ Upload .aab file and submit for review

---

## Need Help?

- Expo Documentation: https://docs.expo.dev/
- EAS Build Guide: https://docs.expo.dev/build/introduction/
- Play Store Publishing: https://docs.expo.dev/distribution/app-stores/
