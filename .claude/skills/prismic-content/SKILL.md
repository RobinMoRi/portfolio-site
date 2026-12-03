---
name: prismic-content
description: Read, write and publish the portfolio's content in Prismic, and update the generated CV. Use when the user asks to change text on romori.dev, add or edit a job, degree or project, update the CV, or check how the CV looks.
---

# Prismic content and the CV

All personal text on romori.dev comes from the Prismic repository `romori-portfolio`, and so does the CV, which the API generates as a PDF. Never put personal text in code.

## Where content lives

| Type | What it holds | Used by |
| --- | --- | --- |
| `home` (single) | Name, headline, location, avatar, email, links, terminal greeting, SEO | Site and CV header |
| `aboutme` (single) | The About text, as `text_block` slices | Site; CV summary if `cv` has none |
| `reusableexperience` | Jobs and degrees. Tag `education` for degrees. | Résumé window and CV |
| `sideproject` | Projects | Projects window; CV when "Show on CV" is on |
| `footercontent` (single) | How the site is built | Settings → About |
| `cv` (single) | CV only: position, address, phone, summary, extracurricular, courses, skills, references | CV |

`reusableexperience` and `sideproject` have a **CV** tab. Its fields hold the CV's formal wording, and each falls back to the site field when empty:

- `cv_title` → `title` (a formal job title, such as "Automation Engineer, Advanced Analytics & Intelligent Automation")
- `cv_description` → `description` (formal bullet points)
- `cv_location`: the city, such as "Stockholm, Sweden"
- `cv_hide` (experience) and `cv_show` (project) choose what the CV shows

## Tone

- **Site** (`title`, `description`, `aboutme`): plain and direct, first person, a short intro plus bullets. No buzzwords.
- **CV** (`cv_*` fields and the `cv` document): formal and complete, one bullet per paragraph or list item, past tense for past jobs.

## Writing content

Use the Prismic MCP tools.

1. Read the documents first, and say what you plan to change before you write.
2. Write into a **release**, never straight to the published content: `create_release`, then `update_documents`, then `present_release`.
3. Publish only when the user asks you to (`publish_release`).
4. Rich text is editor-shape JSON: blocks of type `paragraph` or `list-item`, with `strong`, `em` and `hyperlink` spans.

After publishing:

- The live site updates through the Prismic webhook.
- The CV updates on the next download, within a minute.

## Checking the CV

The CV should fit on **two A4 pages**, and must not go past **three**. Before presenting a release that touches CV content, build it and check:

```sh
cd api
PRISMIC_ACCESS_TOKEN=<token> uv run --no-project --python 3.11 --with-requirements requirements.txt \
  python -m cv build --ref <release ref> --out /tmp/cv.pdf
```

- Without `--ref` it builds from the published content, and no token is needed.
- A release's ref comes from the Prismic API with an access token. Ask the user for one if you need to preview a release.
- It prints the page count and fails when there are more than three pages. If it's over two, say so and suggest what to shorten; if it fails, shorten the formal bullets until it fits.
- Read the PDF to check the result.

The layout lives in `api/cv/template/cv.typ`, a Typst redrawing of the Awesome-CV LaTeX template. Content shaping lives in `api/cv/content.py`. Change the template only when the user asks for a layout change.

## Local site

- `curl -X POST http://localhost:8000/api/revalidate` makes a local production build fetch fresh Prismic content.
- Personal details are public on the site and the CV. Ask before adding a phone number or an address.
