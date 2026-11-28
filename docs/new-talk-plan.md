# New talk plan: Everything you wanted to know about Azure auth (60 minutes)

Status: draft for review. This file is the design only. Nothing in the existing code changes.

How to read it:
- Everything here comes from what Chris and Claude agreed on 2026-11-28.
- Anything marked **(inferred)** is Claude filling a gap. It is not agreed yet. Check it.
- **Open:** items are decisions still to make.
- No timings yet. Chris times the talk with a real walkthrough once it's built.

## Goal

The audience walks out confident in how Entra works.

## Ground rules

- The old talk and its code stay as they are. The new demo is written from scratch on its own branch.
- Same tenants as before: **KickAssDev** (Damon's, the app's home) and **InGenDino** (the customer: John Hammond and Dennis).
- New setup scripts for both tenants.
- No live code changes and no Rider on stage. Each step already has its own backend endpoint. The audience sees code as a snippet in the demo app.
- Users are separate browser profiles: Damon, John Hammond, Dennis.
- Signing in is a single **Login** click. After chapter 1 it is reused, not explained again.

## The two apps

The calendar app is introduced as **screenshots in the PPTX**, not live. (Changed 2026-11-28: the two-pane layout is dropped, because it isn't readable on a projector at a usable font size.)

| Who | Where it runs on stage |
| --- | --- |
| **Damon** (the developer, KickAssDev) | The new "What really happens" demo app, full screen. |
| **John Hammond** and **Dennis Nedry** (InGenDino) | The actual calendar app, each in their own browser profile. |

**Open:** is "the actual calendar app" the existing one in `src/Web`, or a new thin one?

### The "What really happens" demo app (Damon)

Full screen, one step at a time. It shows the HTTP calls with raw status, headers and body, the tokens decoded, and the C# snippet behind the step with its file name.

Architecture: a BFF (backend for frontend).
- ASP.NET Core does the redirect login and holds the tokens.
- A React front end calls a dedicated backend endpoint for each step.
- The backend reverse-proxies API calls and passes the raw status, headers and body to the page.
- The backend code looks like normal ASP.NET Core code.
- Where a chapter shows two ways to do the same thing, the backend holds both and one is commented out. Example: raw `AddOpenIdConnect()`/`AddJwtBearer()` in chapters 1 and 2, Microsoft.Identity.Web in chapter 3.
- **(inferred)** The results Damon gets (profile picture, calendar) show inside the demo app, since the calendar app itself isn't on screen for him.

Other parts:
- John's and Dennis's actions happen in the calendar app or in the Entra portal.
- The digest email arrives in Mailpit.
- **(inferred)** Aspire hosts it all as before: demo app, calendar app, Calendar API, digest, token service, Mailpit.

### Chapter template

Every chapter uses the same three beats:
1. A diagram (sequence of who talks to whom).
2. The raw HTTP, in the demo app.
3. The C# snippet that does it, in the demo app.

---

## Chapter 0: App registration vs Enterprise application

**Point:** there are two objects. The app registration is the app's definition. The Enterprise application (service principal) is that app inside one tenant, where consent and assignments live.

Steps:
1. Explain app registration vs Enterprise application (service principal).
2. Short intro of the calendar app, as screenshots in the PPTX, and the cast: Damon, John Hammond, Dennis Nedry, KickAssDev, InGenDino.

On screen: the PPTX.
Portal: **(inferred)** none, or a quick look at both objects.

**Open:** slides only, or the portal?

## Chapter 1: Signing in

**Point:** an ID token signs you in, and an access token is what calls something.

Steps:
1. Portal: create the web app registration live.
2. Sign in asking for an `id_token` only.
3. Hit **AADSTS700054**, then fix it in the portal.
4. Demo app: decode the `id_token`.
5. Try the profile picture with the `id_token`. It fails.
6. Ask for a Graph scope. Now you get an `access_token`, and the picture works.
7. Portal: the consent is stored on the Enterprise application.

Demo app: Login, then the profile picture (fails, then works). The authorize request, callback, decoded `id_token`, then the code exchange and the decoded `access_token`. C# snippet: raw `AddOpenIdConnect()`.
Portal: create the app registration, fix for AADSTS700054, the Enterprise application's consent.

## Chapter 2: One token, one audience

**Point:** a token is for one API. `aud` decides.

Steps:
1. Portal: the API's app registration is already created, looking like a fresh portal one: default `User.Read`, a client secret, no scope, no redirect URI. Point these out.
2. Portal: expose a scope on the API live.
3. Ask for the API scope dynamically from the web app. Then add it to the web app registration.
4. Portal: reopen the Enterprise application to show the new consent.
5. Call the API with the Graph token. It answers 401. Show `aud`.
6. Demo app HTTP: login, the 3 tokens, the refresh-token exchange, the API call.
7. C# snippet: raw `AddJwtBearer()`.
8. Portal: turn on **Assignment required** on the API's Enterprise application. For delegated calls it still just works. This sets up chapter 4.

**Open:** check whether the 401 error message says signature or audience, so the line on stage matches what the app shows.

## Chapter 3: On-Behalf-Of

**Point:** an API that calls another API as the user trades the user's token for a new one.

Steps:
1. The API reads the user's calendar from Graph.
2. Naive version: forward the incoming token to Graph. It answers 401. This answers the question from the VS Live Orlando audience.
3. Portal: add `Calendars.Read` to the API live. Mention admin consent.
4. Switch to On-Behalf-Of. It fails with **AADSTS65001**.
5. Fix it: `knownClientApplications` on the API, and the web app asks for the API's `.default`.
6. C# snippet: the Microsoft.Identity.Web reveal (the raw version stays in the backend, commented out).

Demo app: the calendar. The forwarded call and its 401, then the OBO token request (`grant_type=jwt-bearer`), the Graph token, and the Graph call.

## Chapter 4: An app with no user (the digest)

**Point:** an app can call things as itself. Then it doesn't need a secret.

Steps:
1. The digest has its own app registration.
2. Client credentials with a client secret. **Cut candidate.**
3. Beat: "no credentials in config".
4. Switch to the digest's managed identity.
5. The digest reads its subscribers from SQL with the managed identity: `CREATE USER [x] FROM EXTERNAL PROVIDER`, plus a role.
6. The digest calls the API for each calendar, with an application permission.
7. **Assignment required** (turned on in chapter 2) blocks it until the app role is assigned. Assign it.
8. The digest email arrives in Mailpit.

Demo app: digest sign-up **(inferred: Damon signs up here)**. The client credentials request (only `.default` is allowed), the token with `roles`, the API call and its error before the role is assigned.
Portal: assign the app role.

## Chapter 5: "It doesn't really work locally"

**Point:** a managed identity needs Azure. On a laptop, the token service plays Azure, and a federated credential makes it trustworthy.

Steps:
1. Screenshot of Kudu showing `IDENTITY_ENDPOINT` and `IDENTITY_HEADER` in App Service, next to the same variables in Aspire.
2. Aspire logs: `GET /msi/token`, then "get Google ID token".
3. Decode the Google token: `iss`, `sub`, `aud`.
4. Show the token service's `client_credentials` request to Entra, with `client_assertion` = the Google token.
5. End in the portal on the managed identity's federated credential. One switch.

On screen: **(inferred)** mostly the Aspire dashboard and logs, with the demo app decoding the Google token.

## Chapter 6: Cross-tenant, the web app

**Point:** going multi-tenant is one switch in the portal and several things you must then do in code.

Steps:
1. John signs in to the calendar app, in his browser profile. **AADSTS50020**.
2. Portal: Damon switches the web app to multi-tenant.
3. Demo app (Damon) screen "Stuff you need to do when you go multi-tenant":
   - The authorize URL: `/organizations` instead of the tenant ID (old and new snippet side by side).
   - Issuer validation plus the `tid` allow-list (C#).
   - `/magic-word` for tenants that aren't customers.
   - Mention: tenant lockdown in the portal.
4. A small "demo" button in a corner of the calendar app shows John's decoded token: `tid`, `iss`. **Open:** keep this button now that John uses the real app?
5. Portal: the Enterprise application now shows up in InGenDino.
6. Dennis, in his browser profile, adds the app to his organization from the calendar app, and removes the API's `Calendars.Read` application permission. John's own calendar still works.

## Chapter 7: Cross-tenant, the digest

**Point:** a daemon across tenants needs its own permission in each tenant, and its managed identity can still be the credential.

Steps:
1. The digest fails for John (John signs up in the calendar app).
2. Explain why going through the API is the problem.
3. The digest calls Graph directly, with its own `Calendars.Read`.
4. Dennis grants it with the admin consent link, in the calendar app.
5. The managed identity is single-tenant, so the multi-tenant Digest registration uses the managed identity's token as its credential. Mention that federated credentials don't chain locally (AADSTS700231).
6. Say "the same `client_assertion` as chapter 5, pointed at InGenDino". Back it with one compressed log row: tenant, client_id, assertion type.
7. John's digest arrives in Mailpit.

---

## Build notes

- **`.default` needs a beat of its own.** Meaning: "everything the portal has assigned to the app". Today it first appears with `knownClientApplications` (chapter 3). It also matters in client credentials (chapter 4), where only `.default` is allowed. Decide how to show it when building.
- **Logging.** **(inferred)** Every token request and API call is visible either in the demo app or in the Aspire logs. Chapters 5 and 7 rely on readable log lines, so their wording matters.
- What the old code already does that the new code can reuse as reference (not copy blindly):
  - `src/TokenService/` emulates the App Service managed identity endpoint with a Google login. Keep the `api://AzureADTokenExchange` special case.
  - `src/Web/Program.cs` and `src/Api/Program.cs`: `organizations` authority, `AadIssuerValidator`, `tid` allow-list.
  - `src/Web/Pages/Digest.cshtml.cs`: the admin consent link.
  - `src/Digest/`: subscribers from SQL with the managed identity, Graph per tenant.

## Build order (agreed)

1. This design, as a plan file on a branch, for review. ← this file
2. Setup scripts for both tenants.
3. Demo app skeleton: backend, React, Login button, snippet viewer.
4. Chapter by chapter. Chris reviews each before the next.
5. Chris times it with a real walkthrough.

## Open items

1. Chapter 0: slides or portal?
2. Chapter 2: does the 401 name signature or audience?
3. Chapter 4: keep or cut the client secret step?
4. `.default`: where its own beat goes.
5. Is the calendar app the existing one in `src/Web`, or a new thin one?
6. Chapter 6: keep the "demo" button that shows John's token?
7. **(inferred)** Whether the old "What really happens" app's sequence diagrams are reused as the chapter diagrams.
