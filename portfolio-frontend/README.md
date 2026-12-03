# romori.dev frontend

A one-page portfolio built with Next.js and Prismic, with a terminal and a few easter eggs.

## Update content

All content lives in Prismic. Publishing a document updates the site, with no code change or deploy.

| What you see | Prismic document |
|---|---|
| Name, headline, intro, links, email, CV, SEO text | **Home** (single document) |
| Terminal greeting and extra commands | **Home → Terminal** tab |
| "Now", Experience and Education | **ReusableExperience** documents. Tag a document `education` to list it under Education. The job with no end date is shown under "Now". |
| Selected work | **SideProject** documents |

Fields left empty on **Home** fall back to the defaults in `lib/defaults.ts`. Until a **Home** document is published, the page uses those defaults.

### Add a terminal command without code

On **Home → Terminal**, add a row to **Extra commands**:

- **Command:** the word a visitor types, such as `coffee`.
- **Output:** what the terminal prints, one paragraph per line.
- **Hidden from help:** turn on to make it a secret. Finding it counts as an easter egg in PostHog.

Built-in commands, such as `help`, always win over an extra command with the same name.

### How updates reach the site

- **Webhook:** in Prismic, under Settings → Webhooks, point a webhook at `https://romori.dev/api/revalidate`. If you set a secret there, set the same value as `PRISMIC_WEBHOOK_SECRET` in the server's env file.
- **Fallback:** the page also rebuilds at least once an hour, in case a webhook call is missed.
- **Previews:** in Prismic, set the preview URL to `https://romori.dev/api/preview`.

### Change the content model

Run Slice Machine to edit document types and push them to Prismic:

```sh
npm run slicemachine
```

## Terminal

Press `` ` `` or `§` anywhere on the page, or use the link in the footer. The commands are in `components/playground/commands.ts`. Type `help` for the public ones; the easter eggs are listed in `cat .secrets`.

## Analytics

PostHog loads only when `NEXT_PUBLIC_POSTHOG_KEY` is set at build time. In CI the key comes from the repository variable `POSTHOG_KEY`.

- **Cookieless:** the site sets no cookies, so it needs no consent banner. Turn on cookieless mode in the PostHog project settings, or PostHog drops the events.
- **Proxy:** events go through `/ingest` on the site's own domain (see `next.config.ts`), so ad blockers don't hide them.
- **Custom events:** `terminal_opened`, `terminal_command`, `easter_egg_found`, `chat_opened`, `chat_started`, `chat_message_sent` and `cv_downloaded` (see `lib/analytics.ts`).

## Develop

```sh
npm install
npm run dev
```

The chat and the `repos` command call the API at `/api/v1`. To use a local API, set `NEXT_PUBLIC_API_HOST=http://localhost:8080`.

Checks:

```sh
npm run typecheck
npm run lint
npm run build
```
