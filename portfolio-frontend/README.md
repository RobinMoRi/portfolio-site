# romori.dev frontend

A single-screen portfolio that looks like a GNOME desktop (Adwaita dark, Arch blue accent), built with Next.js and Prismic. Each section is an app in the dock that opens in a draggable window: About, Projects, Résumé, Terminal, Messages and Settings. The workspace pill in the top bar opens Activities, an app grid with a few hidden apps.

## Update content

All content lives in Prismic. Publishing a document updates the site, with no code change or deploy.

| What you see | Prismic document |
|---|---|
| About window text | **AboutMe** page (its Text Block slices) |
| Name, headline, avatar, links, email, CV, SEO text | **Home** (single document) |
| Terminal greeting and extra commands | **Home → Terminal** tab |
| Résumé window and "Now" in About | **ReusableExperience** documents. Tag a document `education` to list it under Education. The job with no end date is shown under Now. |
| Projects window | **SideProject** documents |
| Settings → About, "built with" text | **footercontent** page |

For fields left empty in **Home**:

- **Headline:** your current job, such as "AI Engineer at Odevo".
- **Avatar:** your initials.
- **Name, email, links, CV and location:** left out wherever they'd show.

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

The types are JSON files in `customtypes/` and `slices/`, managed with the [Prismic CLI](https://prismic.io/docs/cli). Slice Machine is no longer used.

```sh
npx prismic@latest login    # once, in a browser
npx prismic@latest status   # what differs between your files and Prismic
npx prismic@latest push     # send your changes to Prismic
npx prismic@latest pull     # fetch Prismic's types; also regenerates prismicio-types.d.ts
```

`push` and `pull` delete what the other side doesn't have, so commit before running them. The repository and the page routes are in `prismic.config.json`.

## Terminal

Click the Terminal icon in the dock, or press `` ` `` or `§` anywhere on the page. The commands are in `components/playground/commands.ts`. Type `help` for the public ones; the easter eggs are listed in `cat .secrets`. `open projects` (or `about`, `experience`, `messages`, `settings`) opens another app.

Visitors can chat with Robin without leaving the terminal. `msg` opens an IRC-style chat program (`components/playground/IrcChat.tsx`) in place of the shell:

- **Sending:** type and press Enter. The first message asks for name and email inside the chat, then shows a login ID with a copy button. `msg hello` opens the chat and sends "hello" straight away.
- **Replies:** Robin's replies are pushed to the chat as soon as he posts them in Discord (see "Live chat" in the main README). If the push isn't working, the chat checks every 5 seconds instead.
- **Commands:** `/login <id>`, `/id`, `/logout`, `/clear` and `/help`.
- **Leaving:** `/quit`, Esc or Ctrl+C returns to the shell. The shell never prints chat messages; they wait in `msg`.
- **From the shell:** `login <id>` opens the chat and logs in; `logout` leaves the conversation on this device.

## Drone game

UAV Courier (`components/playground/game/`) starts from `play` or `fly` in the terminal, UAV Control in Show Apps, the UAV tile in the top bar's menu, or the Konami code. A dispatcher posts each order as a prompt; the visitor picks up the package and hovers over the right app in the dock to deliver it, while dodging pop-ups and racing agent-v1, a scripted AI drone that sometimes delivers to the wrong app. The round ends with an eval report.

- **Rules:** `engine.ts`, with no drawing in it. The orders and pop-up texts are in `script.ts`.
- **Windows:** the game closes them while it runs and puts them back as they were when it ends.
- **Best score:** kept in the visitor's own browser (local storage), nowhere else.

The terminal and the Messages app share the same conversation (`lib/chatThread.ts`).

## Analytics

PostHog loads only when `NEXT_PUBLIC_POSTHOG_KEY` is set at build time. In CI the key comes from the repository variable `POSTHOG_KEY`.

- **Cookieless:** the site sets no cookies, so it needs no consent banner. Turn on cookieless mode in the PostHog project settings, or PostHog drops the events.
- **Proxy:** page views and errors go through `/ingest` on the site's own domain (see `next.config.ts`). Ad blockers such as uBlock still block PostHog's address for other events, so custom events take another route.
- **Custom events:** `terminal_opened`, `terminal_command`, `easter_egg_found`, `chat_opened`, `chat_started`, `chat_message_sent` and `game_played` (see `lib/analytics.ts`). The site sends them to the API's `/api/v1/events`, which passes on only these events and values (`api/site_events.py`).
- **CV downloads:** the API counts `cv_downloaded` when it serves the PDF, with `via` set to `link`, `terminal` or `direct`. It leaves out bots and link previews.

## Search engines and AI assistants

- **`/sitemap.xml`** (`app/sitemap.ts`): the page and the CV, dated by the latest publish in Prismic. Submit it once in Google Search Console.
- **`/robots.txt`** (`app/robots.ts`): crawlers may read everything except the `/api/` routes. The CV is the one API route they may read. Cloudflare adds its own lines on top.
- **`/llms.txt`** (`app/llms.txt/route.ts`): the about text, links, work, education and projects as plain Markdown, for AI assistants that can't run the desktop. See [llmstxt.org](https://llmstxt.org).

All three are rebuilt with the page, so a publish in Prismic updates them.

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
