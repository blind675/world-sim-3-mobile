# FlatWorld Simulator Mobile

Native iOS and Android viewer for the FlatWorld simulation. This is an Expo and React Native application with a Skia terrain renderer. It talks directly to the public, read-only API in [world-sim-3-server](https://github.com/blind675/world-sim-3-server). The web viewer remains a separate project.

Routine work is committed to `staging`; `main` is reserved for an explicitly requested production release. See the backend's [release workflow](https://github.com/blind675/world-sim-3-server/blob/staging/docs/RELEASE_WORKFLOW.md) and [simulation roadmap](https://github.com/blind675/world-sim-3-server/blob/staging/docs/SIMULATION_ROADMAP.md). The TestFlight workflow listens to `main`, so staging pushes do not start production iOS builds.

## Run

Use an Expo-supported Node.js release (22.13+, 24.3+, or 26+). From this folder:

```sh
npm ci
cp .env.example .env
npm start
```

Open the Expo QR code on a phone with a compatible Expo Go build, or create an Expo development build. Development builds are recommended for testing native behavior and for future store releases. `npm run ios` and `npm run android` launch local simulators if installed. The app defaults to the deployed Railway API; set `EXPO_PUBLIC_API_URL` to a different HTTPS API origin for another environment. This is a public client variable, so it must never contain an API control token.

The app loads world metadata, cached terrain chunks, the object catalogue, and nearby objects and agents. Its bundled object PNGs were exported from the web viewer's SVG artwork, including mushrooms, reeds, and fallen wood; unknown catalogue sprites use a colored fallback. The selected agent's route and timed movement are drawn from the read-only API without requests on animation frames. Pan and pinch the map, tap an agent or object for details, or use **Find agent** to jump to any living agent. The selection card keeps the chosen agent or object visible after the details sheet closes; tap it for more information or use Locate to return to its position. The agent sheet groups current activity, needs, and deeper traits and memories; the active backend behavior is shown when available. Food details show live stock and, for perishable offspring, the time until they rot. **Follow agent** keeps the camera centered on its current position. Manual panning turns follow off. Polling pauses while the app is in the background.

The app icon assets are generated from `scripts/generate-icons.mjs` with `npm run icons`.

With the milestone 3 backend, the app displays simulated day and time and animates multi-cell walking segments along the route, including bends and wrapped edges. Older backends continue to use the single-cell timing fallback.

With the daily-rhythm backend, the status also labels day or night. Selected agent details show its sleep preference and effective vision range when the newer API fields are available.
With the seasonal backend, the header shows the year and season, and the map dims terrain at night while leaving objects and controls visible. Agent temperature now reflects latitude as well as time, height, and weather. Older API responses remain supported.

The climate backend adds a daily weather label and local air temperature in agent details. These fields are read-only and optional for compatibility with older servers.
The More tab also shows species, life stage, simulated age, and lifespan potential from the milestone 8 backend when present. These fields remain optional for older servers.
The milestone 9 backend adds parent IDs for newborns; the More tab shows them when present. Reproduction remains server-owned and has no public mobile control.
With the milestone 11 backend, the Now tab shows whether the selected agent carries fruit, and More shows the fruit's source. The agent collects and eats it autonomously; the mobile viewer remains read-only.

## Checks

```sh
npm run typecheck
npm test
npx expo export --platform ios --platform android
```

The mobile app is currently a read-only viewer. Its terrain tiles are generated from the existing JSON chunk API and cached in memory. This avoids changing the backend before device measurements show whether terrain transfer or rasterization needs a more compact format.

## Repository and deployment

This folder is the [mobile GitHub repository](https://github.com/blind675/world-sim-3-mobile) and is linked to the [Expo project](https://expo.dev/accounts/blind675/projects/flatworld-simulator). `app.json` contains its EAS project ID and native app identifiers. `eas.json` defines separate development, preview, and production environments. The Expo project has `EXPO_PUBLIC_API_URL` set to the Railway API in each environment. It is a public URL, not a secret.

The [TestFlight workflow](.eas/workflows/testflight.yml) runs on non-Markdown pushes to `main` after the Expo project is connected to this GitHub repository. It typechecks and bundles iOS, creates a signed production `.ipa`, then uses Expo Submit to upload that build to App Store Connect for TestFlight. The standard `submit` job works on the Expo free plan; the specialized `testflight` workflow job requires a paid plan for uploading a new EAS build. The `Team (Expo)` internal group receives builds through Apple's automatic distribution, so the workflow does not request manual group assignment. `autoIncrement` in the production build profile gives every build a new build number. Even JavaScript-only main changes can create a new TestFlight build, using Expo build minutes and Apple's processing time.

**One-time GitHub connection:** In [Expo account settings](https://expo.dev/settings), connect GitHub under **Connections** and authorize the Expo GitHub App for `blind675/world-sim-3-mobile`. Then open the [Expo project's GitHub settings](https://expo.dev/accounts/blind675/projects/flatworld-simulator/settings/github), select that repository, and keep the source directory at `/`. This connection is needed for push triggers; the EAS CLI login alone does not connect GitHub.

**Apple setup:** The `Catalin-Andrei BORA` individual Apple Developer team owns `com.blind675.flatworldsim`. Expo stores a dedicated distribution certificate and provisioning profile for this app, and an App Store Connect API key on the same team is assigned for EAS Submit. The key is not committed to Git. The App Store Connect app record is `6832426934`, which is set as `ascAppId` in `eas.json`. The initial submission created a `Team (Expo)` internal TestFlight group and enabled access for the account holder. Build `1.0.0 (3)` reached internal beta testing through automatic distribution. The app currently uses only platform HTTPS encryption, so `ios.config.usesNonExemptEncryption` is `false`; revisit this declaration if cryptography is added.

To run the workflow manually, use `npx eas-cli@latest workflow:run .eas/workflows/testflight.yml`. Monitor builds and submissions in the Expo dashboard. Uploading to TestFlight does not publish the app to the public App Store; that promotion remains a separate App Store Connect action. Android release automation can be added later.
