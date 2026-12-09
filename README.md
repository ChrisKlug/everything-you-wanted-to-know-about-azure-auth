# Everything you wanted to know about Azure auth

The demo code for the talk *Everything you wanted to know about Azure auth*, the 60-minute version.

> Saw the talk in Orlando? That version of the code is on the [`orlando-2026`](https://github.com/ChrisKlug/everything-you-wanted-to-know-about-azure-auth/tree/orlando-2026) branch.

The talk follows one small app, the Kick-Ass Calendar, from its first sign-in to a nightly job that reads calendars in
other organizations' tenants. Most people will get the most out of just reading the code: each chapter of the talk
maps to a few files, listed below.

## What's in here

Everything runs locally under [.NET Aspire](https://aspire.dev). `src/`:

| Project | What it is |
| --- | --- |
| `Zkd.Demo.Azure.Auth.AppHost` | The Aspire app host: starts everything, holds the parameters (secrets), and has the dashboard commands the talk uses (*Set mode*, *Send digest*, *Add customer*). |
| `Web` | The Kick-Ass Calendar: an ASP.NET Core web app that signs people in with OpenID Connect and shows their day. Multi-tenant from chapter 7. |
| `Api` | The Kick-Ass Calendar API: validates access tokens, and gets a token for Microsoft Graph On-Behalf-Of the user (chapter 3) or as itself (chapter 4). |
| `Digest` | The nightly digest: no user, so it signs in as itself. Client secret, then managed identity, then a multi-tenant registration with the managed identity as its credential. Mails go to a local Mailpit. |
| `TokenService` | Plays the Azure platform's managed identity endpoint on a laptop (`IDENTITY_ENDPOINT`). It proves who it is to Entra with a federated credential. |
| `WhatReallyHappens` | The demo app shown on screen: a React front end with a small ASP.NET Core backend that makes the requests and shows every one of them, decoded. One page per chapter. |
| `Zkd.Demo.Azure.Auth.Modes` | The "modes": switches the dashboard flips during the talk (forward the token or On-Behalf-Of, client secret or managed identity...), so the code doesn't have to be edited on stage. |

The code shown on screen is in `src/WhatReallyHappens/Snippets/Shown`: the same logic as the apps, written the way you'd
write it yourself, without the demo's plumbing.

## The chapters

1. **Signing in**: an ID token signs you in, an access token calls something.
2. **One token, one audience**: a token for Graph won't work for your own API. Scopes, refresh tokens.
3. **On-Behalf-Of**: an API calling another API as the user, and how `.default` and consent really work.
4. **An app with no user**: client credentials and app roles.
5. **Managed identity**: no secret to manage.
6. **How managed identities work**: the platform's identity endpoint, and federated credentials.
7. **Cross-tenant, the web app**: going multi-tenant, and only letting in your customers.
8. **Cross-tenant, the digest**: a daemon across tenants, with its managed identity as the credential.
9. **Bonus: federated credentials don't chain.**

## Running it yourself

Fair warning: it's a fair amount of setup, because the talk is about what's set up in Entra. You'll need:

- Two Entra tenants: one that owns the apps, and one playing the customer.
- In the first: three app registrations (the calendar app, its API and the digest), a user-assigned managed identity,
  and an Azure SQL database for the digest's subscribers.
- A Google OAuth client, so the local token service can stand in for Azure's managed identity endpoint.
- Docker, for Mailpit.
- The .NET 10 SDK, Node.js and the Aspire CLI.

The scripts that create all of this aren't part of the repo. Start the AppHost with `aspire run` and the dashboard asks
for the parameters it's missing.

## Questions?

Feel free to reach out if you have questions, or need a hand setting up Entra (or building your solution): chris.klug(a)zure.com. Or open an
issue here, or find me through my GitHub profile: [@ChrisKlug](https://github.com/ChrisKlug).
