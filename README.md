# LegalMetrics Field App · Rounds

The Expo app lets an officer capture package photos on site, review Gemini's nine-category Rule 6 assessment and carry the result into the shared dashboard. Capture can start from the Scan tab or from an assigned stop. The app shows whether photos are saved on the device, received by the server, waiting for analysis or ready to review.

The app uses the same verified officer account as the [web dashboard](https://github.com/AllikaSaiHarsha/legal-metrology-web). The [FastAPI worker](https://github.com/AllikaSaiHarsha/legal-metrology-backend) handles vision analysis through the shared service. The native outbox encrypts stored work per account and resumes transfer using a stable operation ID.

See [Rounds setup](docs/rounds.md) for environment configuration, device builds, demo access and offline behavior.

Run `npm ci`, `npm run typecheck` and `npm test`. A development build is required for device and background sync verification.
