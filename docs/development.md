# NutriScan developer guide

[← Back to NutriScan](../README.md) · [Local setup](../README.md#run-locally) · [Account flows and email delivery](account-flows.md)

## How the app fits together

| Area | What runs there |
| --- | --- |
| [Web client](../client/src/) | React 18, React Router, Motion, Recharts, Axios and Lucide icons. The client sends requests to `/api`. |
| [Server](../server/) | Express handles sign-in, photo analysis, meal logs, profiles and reminders. Mongoose stores account data, meals and photos in MongoDB. |
| [Android](../android/) | A Java WebView loads the hosted web app and adds camera access, file selection and a native Google account picker. |
| [Vercel](../vercel.json) | Vercel serves the React build and routes API requests to [the Express handler](../api/handler.js). A [queue consumer](../api/meal-reminders.js) sends scheduled reminders. |

## Development commands

Run these from the repository root after [local setup](../README.md#run-locally).

| Command | Purpose |
| --- | --- |
| `npm run dev` | Launch the API and React development servers together. |
| `npm run server` or `npm run client` | Start one server at a time. |
| `npm --prefix client test -- --watchAll=false --runInBand` | Run the client tests once. |
| `npm run build` | Compile the client into `client/build`. |
| `npm start` | Start Express. Set `NODE_ENV=production` and build first to serve both the client and API at [localhost:5000](http://localhost:5000). |
| `npm run build:vercel` | Run the [hosted build](../scripts/build-vercel.js) with its 4 MB photo limit. |

## Build for Android

Install JDK 17 and Android SDK Platform 34. From the repository root, build a debug APK against the hosted app.

**Windows PowerShell**

```powershell
cd android
.\gradlew.bat assembleDebug "-PnutriscanServer=https://nutriscan-six-theta.vercel.app"
```

**macOS or Linux**

```sh
cd android
./gradlew assembleDebug -PnutriscanServer=https://nutriscan-six-theta.vercel.app
```

Install `android/app/build/outputs/apk/debug/app-debug.apk` on an Android phone or emulator. To test a local server, use the single-origin production build above. In a debug build, select **Change server** and enter your computer’s private Wi-Fi address or `http://10.0.2.2:5000` for the Android Emulator.

## Optional Google sign-in

1. Create a Google OAuth web client. Register the exact callback URL for the server, such as `http://localhost:5000/api/auth/google/callback` for a local single-origin build.
2. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` on the server.
3. For the native Android picker, create an Android OAuth client in the same project for `com.nutriscan.mobile` and the signing certificate’s SHA-1 fingerprint. Keep the web client ID on the backend.

## Deploy on Vercel

1. Import the repository at its root. The [Vercel configuration](../vercel.json) installs both sets of dependencies and builds the client.
2. Configure `MONGODB_URI` for a reachable, transaction-capable MongoDB deployment and set a strong `JWT_SECRET`. Add a server-side vision key for real scans and [email credentials](account-flows.md) for registration and recovery.
3. If using Google sign-in, register the deployed origin’s callback URL. Set environment variables separately for each Vercel environment you use.
4. Check guest access, registration, scan review and meal logging. On a supported browser, allow notifications under **Alerts**, then select **Test notification**. Scheduled delivery uses Vercel Queues and Web Push.

## Troubleshooting

- **Server setup is incomplete.** Check the database URI and use a freshly generated signing secret.
- **Photo analysis failed.** Check provider credentials, model access and quota. Gemini takes priority if both keys are set. Use **Try an example scan** to test the review UI without a provider.
- **Photo rejected.** Try a JPEG, PNG or WebP within the upload limit. The hosted build accepts up to 4 MB and the default local build accepts up to 10 MB.
- **Camera unavailable.** Use HTTPS or localhost, allow camera access or choose **Upload a photo**.
- **Google sign-in failed.** Check the callback URL and, on Android, the package name and signing certificate.
