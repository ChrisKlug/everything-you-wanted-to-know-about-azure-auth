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

- The old talk stays as it is. The new "What really happens" demo app is written from scratch on its own branch. The existing calendar app (`src/Web`, `src/Api`, `src/Digest`) is reused, with the changes under "Reusing the calendar app".
- Same tenants as before: **KickAssDev** (Damon's, the app's home) and **InGenDino** (the customer: John Hammond and Dennis).
- New setup scripts for both tenants.
- No live code changes and no Rider on stage. Each step already has its own backend endpoint, and behaviour changes are "modes" switched from the Aspire dashboard (see "Modes"). The audience sees code only as snippets in the demo app.
- Users are separate browser profiles: Damon, John Hammond, Dennis.
- Signing in is a single **Login** click. After chapter 1 it is reused, not explained again.
- **Every kind of HTTP request is shown in the demo app at least the first time it happens** (method, URL with its query, headers, body, and the raw response). For example, chapter 1 shows the authorize request with `response_type=id_token` before the redirect and AADSTS700054. Repeats can be collapsed behind the single Login click. (Decided 2026-11-28.)
- **Every token is decoded in two stages** the first time: split on the dots into header, payload and signature, then decoded. Like the old app's raw, split, decoded views.

## The two apps

The calendar app is introduced as **screenshots in the PPTX**, not live. (Changed 2026-11-28: the two-pane layout is dropped, because it isn't readable on a projector at a usable font size.)

| Who | Where it runs on stage |
| --- | --- |
| **Damon** (the developer, KickAssDev) | The new "What really happens" demo app, full screen. |
| **John Hammond** and **Dennis Nedry** (InGenDino) | The actual calendar app, each in their own browser profile. |

The calendar app is the existing one in `src/Web`, with the Calendar API (`src/Api`) and the digest (`src/Digest`). Decided 2026-11-28.

### The "What really happens" demo app (Damon)

Full screen, one step at a time. It shows the HTTP calls with raw status, headers and body, the tokens decoded, and the C# snippet behind the step with its file name.

Architecture: a BFF (backend for frontend).
- ASP.NET Core does the redirect login and holds the tokens.
- A React front end calls a dedicated backend endpoint for each step.
- The backend reverse-proxies API calls and passes the raw status, headers and body to the page.
- The backend code looks like normal ASP.NET Core code.
- Backend sign-in is the raw `AddOpenIdConnect()` (changed 2026-11-28, when building chapter 1: Microsoft.Identity.Web goes through MSAL, which always adds `offline_access`, so chapter 1 would get a refresh token). Microsoft.Identity.Web is revealed in the API, chapter 3. The backend code isn't shown on stage. What the audience sees is the snippets in the demo app.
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

Steps (changed 2026-11-28: all three registrations are pre-created by setup, owned by Damon):
1. PPTX: the calendar app as screenshots (chapter 0). Then the Aspire dashboard: point at the pieces. The demo app and the calendar app won't start: `web-client-secret` is missing.
2. Portal: Owned applications shows all three registrations. The web one has both redirect URIs (demo app and calendar app), ID tokens unticked, and no secret.
3. Portal: create the client secret live, and paste it into `web-client-secret` in the dashboard.
4. Sign in asking for an `id_token` only.
5. Hit **AADSTS700054**, then fix it in the portal (tick ID tokens).
6. Demo app: the form POST back to the redirect URI, with the raw `id_token`. Decode it in two stages, like the old app (`main:src/WhatReallyHappens/wwwroot/js/tokens.js`): first split on the dots into its 3 parts (header, payload, signature, colour coded), then base64url-decode header and payload. Point at `iss`, `aud`, `sub`, `name`.
7. Try the profile picture with the `id_token`: the app sends it to Graph `/me/photo/$value`. Show the raw 401 response, then point at `aud`: the token is for the app, not for Graph.
8. Scroll back up. A toggle (like the old app) switches the response type to `code`. That enables a `User.Read` toggle (disabled in `id_token` mode); ticking it adds `User.Read` to the scope in the request, no typing. Mention that the registration already lists `User.Read` by default. Run the whole flow again, each request shown raw: the authorize request, consent, the code coming back, the token POST with the code and the client secret.
   The token response gets two panes side by side, `id_token` and `access_token`, each split, decoded and its claims shown. Readable at projector font size. No `offline_access` in chapter 1, so there is no refresh token yet: it first appears in chapter 2.
   Then request the profile picture again. A badge on the request shows which token it uses: the `access_token` when there is one, otherwise the `id_token`. Nothing is switched, Damon just points at the badge. The picture works.
9. Portal, ends the chapter: Enterprise applications → *Kick-Ass Calendar* → Permissions shows the consent: `User.Read` plus the OpenID Connect scopes.

Demo app: Login, then the profile picture (fails, then works). The authorize request, callback, decoded `id_token`, then the code exchange and the decoded `access_token`. C# snippet: raw `AddOpenIdConnect()`.
Portal: Owned applications, the client secret, the fix for AADSTS700054, the Enterprise application's consent.

## Chapter 2: One token, one audience

**Point:** a token is for one API, and `aud` says which. You get one access token at a time.

Built 2026-11-29. The step-by-step is in Runsheet.md (OneDrive talk folder). In short:
1. Diagram: the token we have is for Graph; one audience per token, one token per request.
2. Demo app: Login with `User.Read`. The token is for Graph. Code tab: what the API expects (a curated single-tenant snippet; the real API is already multi-tenant for chapter 6).
3. Portal: expose an API on the pre-created API registration, App ID URI and `KickAssCalendar.Read`, typed live (Hammerspoon).
4. Explain: one access token at a time. A refresh token can be swapped for another scope (Entra, not the spec).
5. Demo app: Login with `offline_access` and `KickAssCalendar.Read` (`User.Read` first). Two consent screens, one per app. Cancel.
6. Portal: `knownClientApplications` on the API. Login again: one consent screen.
7. Demo app: still a Graph token (the first scope wins). Swap the refresh token: `ver` 1, `aud` the App ID URI.
8. Portal: the API's manifest, `requestedAccessTokenVersion` to 2. Swap again: `ver` 2, `aud` the API's client ID. The API accepts v2 only.
9. Demo app: call the API's `/me` (needs the scope): 200.
10. Portal: the consent includes the scope. Assignment required on, for chapter 4.

## Chapter 3: On-Behalf-Of

**Point:** an API that calls another API as the user trades the user's token for a new one.

Built 2026-11-29. The step-by-step is in Runsheet.md. In short: the diagram; the demo app calls the API's `/calendar` (API mode **Forward token**) and Graph says 401 (the token's `aud` is the API); `Calendars.Read` added to the API live; mode **On-Behalf-Of**: AADSTS65001; Login with the API's `.default` (`knownClientApplications` from chapter 2 makes the consent cover the API's `Calendars.Read`); On-Behalf-Of works and Graph answers. Code tabs: forwarding, On-Behalf-Of by hand, Microsoft.Identity.Web.

The demo app shows what the API did: the API sends back the requests it made in an `X-Demo-Trace` response header when the demo app asks for it. Demo plumbing only.

## Chapter 4: An app with no user (the digest)

**Point:** an app can call an API as itself, with nobody signed in. That's an app role, a different kind of permission.

Built 2026-11-29. The step-by-step is in Runsheet.md. In short: the diagram (everything from before dimmed, digest → API highlighted); **Run the digest** in the demo app: client credentials with the client secret, `.default` only, and Entra says AADSTS501051 (Assignment required, from chapter 2); explain app roles; create `KickAssCalendar.Read.All` on the API and grant it to the digest (application permission, admin consent); run again: `roles` in the token and the API answers, but the API's own Graph call says 403 (its client credentials token has no roles) and the mail is empty; add Graph's `Calendars.Read` as an application permission on the API, next to chapter 3's delegated one, and grant admin consent; run again: the mail has the day. Code tabs: client credentials by hand, Azure.Identity, Microsoft.Identity.Web, and what the API expects.

The digest sends back the requests it made in `X-Demo-Trace`, like the API. Demo plumbing only. Only the home tenant's subscribers get a digest until chapter 7 (single-tenant registration). Setup makes the digest's registration a SQL user. The API's Graph application permission is added live.

Managed identity moved to chapter 5.

## Chapter 5: Managed identity, and "it doesn't really work locally"

**Point:** no secret in config. A managed identity gets its tokens from the platform. On a laptop, the token service plays the platform, and a federated credential makes it trustworthy.

Steps:
1. Beat: "no credentials in config".
2. Set the digest credential mode to **Managed identity**. Show the different code (`ManagedIdentityCredential`, SQL without a password). Run: AADSTS501051, the identity has no app role.
3. **Live, important:** assign the app role to the managed identity with `az` (the portal can't). Hammerspoon Cmd+Opt+P. Setup must not do it. Run again: it works.
4. How managed identities work: `CREATE USER [x] FROM EXTERNAL PROVIDER`.
5. Screenshot of Kudu showing `IDENTITY_ENDPOINT` and `IDENTITY_HEADER` in App Service, next to the same variables in Aspire.
6. Aspire logs: `GET /msi/token`, then "get Google ID token".
7. Decode the Google token: `iss`, `sub`, `aud`.
8. Show the token service's `client_credentials` request to Entra, with `client_assertion` = the Google token.
9. End in the portal on the managed identity's federated credential. One switch.

On screen: **(inferred)** mostly the Aspire dashboard and logs, with the demo app decoding the Google token.

## Chapter 6: Cross-tenant, the web app

**Point:** going multi-tenant is one switch in the portal and several things you must then do in code.

Steps:
1. John signs in to the calendar app, in his browser profile. **AADSTS50020**.
2. Portal: Damon switches the web app **and the API** to multi-tenant, like in the current demo.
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
3. Set the digest to call Graph directly, with its own `Calendars.Read` (data mode **Graph directly**, credential mode **Managed identity as federated credential**).
4. Dennis grants it with the admin consent link, in the calendar app.
5. The managed identity is single-tenant, so the multi-tenant Digest registration uses the managed identity's token as its credential. Mention that federated credentials don't chain locally (AADSTS700231).
6. Say "the same `client_assertion` as chapter 5, pointed at InGenDino". Back it with one compressed log row: tenant, client_id, assertion type.
7. John's digest arrives in Mailpit.

---

## Modes

Behaviour that changes during the talk is a **mode**, not a code edit.

- **Pattern:** strategy pattern, picked per request. One interface, one small class per mode. A factory reads the current mode through `IOptionsMonitor`, so a change takes effect without a restart.
- **Switching:** one Aspire dashboard command, **Set mode**. It uses the interaction service to show a dropdown of the modes, with the current mode preselected.
- **Digest modes:**
  - Credential: Client secret, Managed identity, Managed identity as federated credential (for the Digest registration, chapter 7).
  - Data: Via API, Graph directly.
- **API modes:** Forward token, On-Behalf-Of.
- **(inferred)** How the dashboard command reaches the running app (for example a parameter or environment value the app watches) is decided when building.

## Reusing the calendar app

What has to change in the existing `src/Web`, `src/Api` and `src/Digest` so they fit this plan:

1. **The digest is in its final, chapter 7 state.** Today it only does "Digest registration, with the managed identity's token as credential, calling Graph directly". Add the credential and data modes above.
2. **The API registration is multi-tenant too.** Damon flips it live in chapter 6, together with the web app. No code change needed.
3. **The API only has the final On-Behalf-Of code** (`src/Api/CalendarEndpoints.cs`). Add the Forward token mode, and use Microsoft.Identity.Web with the raw version commented out.
4. **Hard-coded names** the setup scripts must recreate exactly, or move into config:
   - the App ID URI `api://kickassdev.se/calendar`, in `src/Web/Program.cs` and the old slides (chapter 2's "expose a scope live" must type the same URI)
   - the SQL server `kickassdev-calendar.database.windows.net`, in `src/Digest/Program.cs`
   - the managed identities' subscription and resource-group path, in `AppHost.cs`
   - the Google client ID, in `src/TokenService/appsettings.json`
5. **The customer allow-list must include KickAssDev.** `customer-tenants` defaults to empty, and the API's `/calendar` requires `tid` to be on it. Setup puts the home tenant there.
   InGenDino is added in chapter 6, from the dashboard, without a restart: Web and API read `Customers:TenantIds` with `IOptionsMonitor`, and a dashboard command (like *Set mode*) writes it. Build with chapter 6.
6. **Shared web registration.** The demo app and the calendar app share the web registration. Setup pre-creates it with both redirect URIs; only its secret is created live.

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
2. Setup scripts for both tenants (they cover "Reusing the calendar app" items 4 to 6).
3. Demo app skeleton: backend, React, Login button, snippet viewer.
4. Chapter by chapter. Chris reviews each before the next.
5. Chris times it with a real walkthrough.

## Open items

1. Chapter 0: slides or portal?
2. Chapter 2: does the 401 name signature or audience?
3. Chapter 4: keep or cut the client secret step?
4. `.default`: where its own beat goes.
5. Chapter 6: keep the "demo" button that shows John's token?
6. **(inferred)** Whether the old "What really happens" app's sequence diagrams are reused as the chapter diagrams.
