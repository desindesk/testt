# What is needed before other people can use the app

The app is built and tested with stand-ins. These things only the owner can get. The names in the last column are settings of the server (`.env.example` lists them all). `npm run doctor` says which ones are still missing.

## First

| What | Why | Where to get it | Setting |
| --- | --- | --- | --- |
| A domain and a server with PostgreSQL 17 | People open the app there, and links in emails lead there | Any hosting company | `WEB_ORIGIN`, `DATABASE_URL`, `CWOS_API_BASE_URL` |
| An email service, and the domain confirmed in it | Without it nobody gets an invitation, a verification link or a new password | Resend or Postmark | `EMAIL_PROVIDER`, `RESEND_API_KEY` or `POSTMARK_SERVER_TOKEN`, `EMAIL_FROM_ADDRESS` |
| A second address such as `reply.your-domain` whose mail goes to the email service | Accept, Maybe and Decline in Gmail or Outlook then show in the app. Without it guests answer on a web page | Postmark, an inbound stream. It sends to `/v1/public/email-replies` | `EMAIL_REPLY_DOMAIN`, `EMAIL_REPLY_SECRET` |
| Terms and Privacy Policy, read by a lawyer | People agree to them when they sign up. Drafts are in `docs/legal` | A lawyer | `CWOS_TERMS_VERSION`, `CWOS_TERMS_URL`, `CWOS_PRIVACY_URL` |

## For the desktop app

| What | Why | Where to get it | Setting |
| --- | --- | --- | --- |
| A code signing certificate for Windows | Without it Windows warns before installing | A certificate authority | The build machine |
| An Apple Developer account | Without it a Mac refuses the app | Apple | The build machine |
| An address for the download | Projects are made in the desktop app, so people in a browser need the link | The same server, or a file host | `CWOS_DESKTOP_DOWNLOAD_URL` |
| An address for updates | It is a placeholder now | The same server | `publish.url` in `apps/desktop/packaging/electron-builder.yml` |

## Last, as the owner decided on 25 December 2026

| What | Why | Setting |
| --- | --- | --- |
| Auth0, with Google, Microsoft and Apple in it, and `com.creativeworkos.app://auth/callback` as an allowed address for the phone app | Signing in. **Nobody outside can sign in before this is done** | `AUTH0_*` |
| Stripe | Taking payments. **A studio becomes read-only when its 30 free days end**, so this has to be ready by then | `STRIPE_*` |
| OpenAI | Answers of the AI. Search works without it | `OPENAI_API_KEY` |

Never send a key in a chat or put it in this repository. Enter it in the settings of the server.
