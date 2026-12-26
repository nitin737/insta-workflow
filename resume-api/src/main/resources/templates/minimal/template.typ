#let data = json("data.json")
#let theme = json("theme.json")

#let get-str(dict, key, fallback: "") = {
  if key in dict and dict.at(key) != none { str(dict.at(key)) } else { fallback }
}

#let normalize-hex(raw, fallback) = {
  let cleaned = raw.trim().trim("#")
  if cleaned.len() == 6 or cleaned.len() == 3 { rgb("#" + cleaned) } else { rgb(fallback) }
}

#let primary = normalize-hex(get-str(theme, "primaryColor", fallback: "111827"), "#111827")
#let accent = normalize-hex(get-str(theme, "accentColor", fallback: "4b5563"), "#4b5563")
#let paper-size = if lower(get-str(theme, "pageSize", fallback: "LETTER")) == "a4" { "a4" } else { "us-letter" }
#let basics = if "basics" in data and data.basics != none { data.basics } else { (:) }

#set document(title: get-str(basics, "name", fallback: "Resume"))
#set page(
  paper: paper-size,
  margin: (top: 0.55in, bottom: 0.55in, left: 0.58in, right: 0.58in),
  footer: context {
    align(right, text(size: 7.2pt, fill: rgb("#9ca3af"))[
      #counter(page).display() / #counter(page).final().first()
    ])
  }
)
#set text(
  font: ("DejaVu Sans", "Liberation Sans", "Helvetica", "Arial"),
  size: 9pt,
  fill: rgb("#374151"),
)
#set par(leading: 0.6em)

#let normalize-url(u) = {
  if u.starts-with("http://") or u.starts-with("https://") { u } else { "https://" + u }
}

#let display-url(u) = {
  u.replace("https://", "").replace("http://", "")
}

#let swiss-row(label, body) = {
  grid(
    columns: (108pt, 1fr),
    column-gutter: 16pt,
    text(size: 7.3pt, weight: "bold", tracking: 1pt, fill: rgb("#6b7280"))[#upper(label)],
    body
  )
  v(10pt)
  line(length: 100%, stroke: 0.5pt + rgb("#e5e7eb"))
  v(10pt)
}

// Header
#text(size: 24pt, weight: "light", fill: primary)[#get-str(basics, "name", fallback: "Full Name")]
#if get-str(basics, "title") != "" [
  #linebreak()
  #v(2pt)
  #text(size: 10pt, fill: accent)[#get-str(basics, "title")]
]
#v(8pt)
#let parts = ()
#if get-str(basics, "email") != "" { parts.push(link("mailto:" + get-str(basics, "email"))[#get-str(basics, "email")]) }
#if get-str(basics, "phone") != "" { parts.push([#get-str(basics, "phone")]) }
#if get-str(basics, "location") != "" { parts.push([#get-str(basics, "location")]) }
#for field in ("linkedin", "github", "website") {
  let val = get-str(basics, field)
  if val != "" { parts.push(link(normalize-url(val))[#display-url(val)]) }
}
#text(size: 8pt, fill: rgb("#6b7280"))[#parts.join([   ])]
#v(8pt)
#line(length: 100%, stroke: 0.75pt + primary)
#v(12pt)

#if get-str(basics, "summary") != "" [
  #swiss-row("About", text(size: 9pt)[#get-str(basics, "summary")])
]

#if "experience" in data and data.experience != none and data.experience.len() > 0 [
  #swiss-row("Experience")[
    #for exp in data.experience [
      #block(breakable: false, below: 9pt)[
        #grid(
          columns: (1fr, auto),
          gutter: 8pt,
          text(weight: "bold", size: 9.4pt, fill: primary)[
            #if get-str(exp, "title") != "" { get-str(exp, "title") } else { get-str(exp, "company") }
          ],
          text(size: 7.9pt, fill: rgb("#6b7280"))[#get-str(exp, "date")]
        )
        #let meta = ()
        #if get-str(exp, "title") != "" and get-str(exp, "company") != "" { meta.push(get-str(exp, "company")) }
        #if get-str(exp, "location") != "" { meta.push(get-str(exp, "location")) }
        #if meta.len() > 0 [
          #v(1pt)
          #text(size: 8.4pt, fill: accent)[#meta.join(", ")]
        ]
        #if "highlights" in exp and exp.highlights != none and exp.highlights.len() > 0 [
          #v(2.5pt)
          #list(
            marker: text(fill: rgb("#9ca3af"))[—],
            indent: 2pt,
            body-indent: 5pt,
            spacing: 3pt,
            ..exp.highlights.map(hl => text(size: 8.7pt)[#hl])
          )
        ]
      ]
    ]
  ]
]

#if "projects" in data and data.projects != none and data.projects.len() > 0 [
  #swiss-row("Projects")[
    #for proj in data.projects [
      #block(breakable: false, below: 8pt)[
        #grid(
          columns: (1fr, auto),
          gutter: 8pt,
          text(weight: "bold", size: 9.4pt, fill: primary)[#get-str(proj, "name")],
          text(size: 7.9pt, fill: rgb("#6b7280"))[#get-str(proj, "date")]
        )
        #if "highlights" in proj and proj.highlights != none and proj.highlights.len() > 0 [
          #v(2pt)
          #list(
            marker: text(fill: rgb("#9ca3af"))[—],
            indent: 2pt,
            body-indent: 5pt,
            spacing: 3pt,
            ..proj.highlights.map(hl => text(size: 8.7pt)[#hl])
          )
        ]
      ]
    ]
  ]
]

#if "skills" in data and data.skills != none and data.skills.len() > 0 [
  #swiss-row("Skills")[
    #for (cat, val) in data.skills.pairs() [
      #text(weight: "bold", size: 8.7pt, fill: primary)[#cat:] #text(size: 8.7pt)[#if val != none { str(val) } else { "" }]
      #v(2pt)
    ]
  ]
]

#if "education" in data and data.education != none and data.education.len() > 0 [
  #swiss-row("Education")[
    #for edu in data.education [
      #block(breakable: false, below: 6pt)[
        #grid(
          columns: (1fr, auto),
          gutter: 8pt,
          text(weight: "bold", size: 9.3pt, fill: primary)[#get-str(edu, "degree")],
          text(size: 7.9pt, fill: rgb("#6b7280"))[#get-str(edu, "date")]
        )
        #let em = ()
        #if get-str(edu, "institution") != "" { em.push(get-str(edu, "institution")) }
        #if get-str(edu, "location") != "" { em.push(get-str(edu, "location")) }
        #if em.len() > 0 [
          #v(1pt)
          #text(size: 8.4pt, fill: accent)[#em.join(", ")]
        ]
      ]
    ]
  ]
]

#if "certifications" in data and data.certifications != none and data.certifications.len() > 0 [
  #grid(
    columns: (108pt, 1fr),
    column-gutter: 16pt,
    text(size: 7.3pt, weight: "bold", tracking: 1pt, fill: rgb("#6b7280"))[CREDENTIALS],
    [
      #for cert in data.certifications [
        #grid(
          columns: (1fr, auto),
          gutter: 8pt,
          [#text(weight: "bold", size: 8.7pt, fill: primary)[#get-str(cert, "name")]#if get-str(cert, "issuer") != "" [ — #text(fill: rgb("#6b7280"))[#get-str(cert, "issuer")]]],
          text(size: 7.9pt, fill: rgb("#6b7280"))[#get-str(cert, "date")]
        )
        #v(2pt)
      ]
    ]
  )
]
