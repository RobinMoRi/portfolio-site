// The CV's layout: a redrawing of the Awesome-CV LaTeX template
// (https://github.com/posquit0/Awesome-CV) in Typst, with its fonts, sizes,
// colours and spacing. The content arrives as JSON in sys.inputs.data; see
// cv/content.py for its shape.
//
// The spacing below was measured against a PDF made with the LaTeX template,
// line by line, so the two look the same.

#let data = json(bytes(sys.inputs.data))

// ── Awesome-CV's colours and fonts ─────────────────────────────────────

#let darktext = rgb("#414141")
#let body-colour = rgb("#333333")
#let graytext = rgb("#5D5D5D")
#let lighttext = rgb("#999999")

#let header-font = "Roboto"
#let body-font = "Source Sans 3"
#let icon-solid = "Font Awesome 6 Free"
#let icon-brands = "Font Awesome 6 Brands"

// ── Spacing ────────────────────────────────────────────────────────────

#let line-gap = 0.55em // 10.9 pt from line to line in 9 pt text
#let paragraph-gap = 11.8pt // between the summary's paragraphs
#let first-section-gap = 20.8pt // from the contact line to the first heading
#let section-gap = 23.5pt // from the end of a section to the next heading
#let table-to-section = 20.6pt // the same, after a table
#let heading-to-text = 10.3pt
#let heading-to-table = 12.6pt
#let heading-to-entry = 14.1pt
#let entry-gap = 9.4pt // from the last bullet to the next entry
#let table-row-gap = 6.9pt
#let entry-row-gap = 8.2pt // organisation to job title
#let entry-to-bullets = 7.25pt

#set document(title: data.name + " – CV", author: data.name)
#set page(paper: "a4", margin: (left: 1.4cm, right: 1.4cm, top: 0.8cm, bottom: 1.8cm))
#set text(font: body-font, weight: "light", size: 9pt, fill: body-colour, lang: "en", hyphenate: true)
// Like LaTeX, justified lines may squeeze word spaces to two thirds, so
// paragraphs break where they would in the LaTeX version.
#set par(
  justify: true,
  leading: line-gap,
  spacing: paragraph-gap,
  justification-limits: (spacing: (min: 66.67% + 0pt, max: 150% + 0pt), tracking: (min: -0.012em, max: 0pt)),
)
#set block(above: 0pt, below: 0pt)
#set list(
  marker: text(fill: body-colour)[•],
  indent: 0.7pt,
  body-indent: 0.6em,
  spacing: line-gap,
)

// ── Pieces ─────────────────────────────────────────────────────────────

/// Text with bold, italic and link spans, as built by content.py.
#let runs(items) = for item in items {
  let piece = item.text
  if item.bold { piece = text(weight: "bold", piece) }
  if item.italic { piece = emph(piece) }
  if item.url != none { piece = link(item.url, piece) }
  piece
}

#let icon(name) = {
  let glyphs = (
    phone: (icon-solid, "\u{f3cd}"),
    email: (icon-solid, "\u{f0e0}"),
    github: (icon-brands, "\u{f092}"),
    linkedin: (icon-brands, "\u{f08c}"),
    web: (icon-solid, "\u{f0ac}"),
  )
  let (font, glyph) = glyphs.at(name, default: glyphs.web)
  text(font: font, weight: if font == icon-solid { 900 } else { 400 }, glyph)
}

#let header() = {
  set align(center)
  set par(justify: false, spacing: 0pt, leading: 0pt)
  block(text(font: header-font, weight: "thin", size: 32pt, fill: body-colour, data.name))
  v(10.4pt)
  if data.position != "" {
    block(text(size: 7.6pt, weight: "regular", fill: body-colour, smallcaps(data.position)))
    v(6.5pt)
  }
  if data.address != "" {
    block(text(font: header-font, weight: "regular", size: 8pt, style: "italic", fill: lighttext, data.address))
    v(6.8pt)
  }
  let separator = h(0.9em) + text(fill: body-colour)[|] + h(0.9em)
  block(text(font: header-font, weight: "regular", size: 6.8pt, fill: body-colour, data
    .contacts
    .map(contact => link(contact.url)[#icon(contact.icon) #contact.text])
    .join(separator)))
}

#let section(title, after: none) = {
  v(if after == none { first-section-gap } else if after == "table" { table-to-section } else { section-gap })
  block(sticky: true)[
    #text(size: 16pt, weight: "bold", fill: body-colour, title)#h(0.2em)#box(width: 1fr, line(
        length: 100%,
        stroke: 0.9pt + graytext,
      ))
  ]
}

/// One job, degree or project. Like the LaTeX version, an entry is never split
/// across pages: it moves to the next page whole.
#let entry(item, first: false) = {
  // Weak, so the gap disappears when the entry starts a page.
  v(if first { heading-to-entry } else { entry-gap }, weak: true)
  let bullets = item.bullets.map(runs)
  if item.skills.len() > 0 {
    bullets.push[#text(weight: "bold")[Skills:] #item.skills.join(" · ")]
  }
  block(breakable: false, {
    grid(
      columns: (1fr, auto),
      row-gutter: entry-row-gap,
      text(size: 10pt, weight: "bold", fill: darktext, item.org),
      align(right, text(size: 9pt, style: "italic", fill: graytext, item.location)),
      text(size: 8pt, weight: "regular", fill: graytext, smallcaps(item.title)),
      align(right, text(size: 8pt, style: "italic", fill: graytext, item.date)),
    )
    if bullets.len() > 0 {
      v(entry-to-bullets)
      list(..bullets)
    }
  })
}

#let table-rows(rows) = {
  v(heading-to-table)
  grid(
    columns: (21.5mm, 1fr),
    column-gutter: 3.6mm,
    row-gutter: table-row-gap,
    ..rows
      .map(row => (
        align(right + horizon, text(size: 10pt, weight: "bold", fill: darktext, row.label)),
        par(justify: false, text(hyphenate: false, row.value)),
      ))
      .flatten(),
  )
}

// ── The page ───────────────────────────────────────────────────────────

#header()

#for (index, s) in data.sections.enumerate() {
  section(s.title, after: if index == 0 { none } else { data.sections.at(index - 1).kind })
  if s.kind == "paragraphs" {
    v(heading-to-text)
    for paragraph in s.paragraphs { par(runs(paragraph)) }
  } else if s.kind == "entries" {
    for (number, item) in s.entries.enumerate() { entry(item, first: number == 0) }
  } else if s.kind == "table" {
    table-rows(s.rows)
  } else if s.kind == "text" {
    v(heading-to-text)
    par(s.text)
  }
}

// Read by render.py to check the two-page limit.
#context [#metadata(counter(page).final().first()) <page-count>]
