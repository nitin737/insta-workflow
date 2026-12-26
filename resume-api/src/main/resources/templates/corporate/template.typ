#let data = json("data.json")
#let theme = json("theme.json")

#let get-str(dict, key, fallback: "") = {
  if key in dict and dict.at(key) != none { str(dict.at(key)) } else { fallback }
}

#let normalize-hex(raw, fallback) = {
  let cleaned = raw.trim().trim("#")
  if cleaned.len() == 6 or cleaned.len() == 3 { rgb("#" + cleaned) } else { rgb(fallback) }
}

#let primary = normalize-hex(get-str(theme, "primaryColor", fallback: "111111"), "#111111")
#let accent = normalize-hex(get-str(theme, "accentColor", fallback: "4a4a4a"), "#4a4a4a")
#let paper-size = if lower(get-str(theme, "pageSize", fallback: "LETTER")) == "a4" { "a4" } else { "us-letter" }
#let basics = if "basics" in data and data.basics != none { data.basics } else { (:) }

#set document(title: get-str(basics, "name", fallback: "Resume"))
#set page(
  paper: paper-size,
  margin: (top: 0.45in, bottom: 0.5in, left: 0.5in, right: 0.5in),
  footer: context {
    align(right, text(size: 7.5pt, fill: rgb("#777777"))[
      Page #counter(page).display() of #counter(page).final().first()
    ])
  }
)
#set text(
  font: ("DejaVu Sans", "Liberation Sans", "Helvetica", "Arial"),
  size: 9pt,
  fill: rgb("#1f1f1f"),
)
#set par(leading: 0.52em)

#let section-title(title, first: false) = {
  if not first { v(12pt) }
  block(
    width: 100%,
    stroke: (bottom: 1pt + primary),
    inset: (bottom: 3pt),
    sticky: true,
    text(size: 9pt, weight: "bold", tracking: 1.1pt, fill: primary)[#upper(title)]
  )
  v(5pt)
}

#let normalize-url(u) = {
  if u.starts-with("http://") or u.starts-with("https://") { u } else { "https://" + u }
}

#let display-url(u) = {
  u.replace("https://", "").replace("http://", "")
}

// Header
#block(
  width: 100%,
  stroke: (bottom: 1.5pt + primary),
  inset: (bottom: 8pt),
  below: 12pt,
)[
  #text(size: 22pt, weight: "bold", tracking: 1.2pt, fill: primary)[#upper(get-str(basics, "name", fallback: "Full Name"))]
  #if get-str(basics, "title") != "" [
    #linebreak()
    #v(2pt)
    #text(size: 10pt, tracking: 1.4pt, fill: accent)[#upper(get-str(basics, "title"))]
  ]
]

// 2-Column Body
#grid(
  columns: (30%, 70%),
  column-gutter: 14pt,
  [
    // Left Sidebar
    #section-title("Contact", first: true)
    #for (label, field) in (("Phone", "phone"), ("Email", "email"), ("Location", "location")) {
      let val = get-str(basics, field)
      if val != "" [
        #block(below: 5pt)[
          #text(size: 7.2pt, weight: "bold", tracking: 0.7pt, fill: rgb("#666666"))[#upper(label)]
          #linebreak()
          #if field == "email" {
            link("mailto:" + val)[#text(size: 8.5pt, fill: rgb("#1f1f1f"))[#val]]
          } else {
            text(size: 8.5pt, fill: rgb("#1f1f1f"))[#val]
          }
        ]
      ]
    }
    #for (label, field) in (("LinkedIn", "linkedin"), ("GitHub", "github"), ("Website", "website")) {
      let val = get-str(basics, field)
      if val != "" [
        #block(below: 5pt)[
          #text(size: 7.2pt, weight: "bold", tracking: 0.7pt, fill: rgb("#666666"))[#upper(label)]
          #linebreak()
          #link(normalize-url(val))[#text(size: 8.5pt, fill: rgb("#1f1f1f"))[#display-url(val)]]
        ]
      ]
    }

    #if "skills" in data and data.skills != none and data.skills.len() > 0 [
      #section-title("Skills")
      #for (cat, val) in data.skills.pairs() [
        #block(breakable: false, below: 6pt)[
          #text(size: 8.6pt, weight: "bold", fill: primary)[#cat]
          #linebreak()
          #text(size: 8.3pt, fill: rgb("#333333"))[#if val != none { str(val) } else { "" }]
        ]
      ]
    ]

    #if "education" in data and data.education != none and data.education.len() > 0 [
      #section-title("Education")
      #for edu in data.education [
        #block(breakable: false, below: 8pt)[
          #text(size: 8.8pt, weight: "bold", fill: primary)[#get-str(edu, "degree")]
          #if get-str(edu, "institution") != "" [
            #linebreak()
            #text(size: 8.4pt, fill: rgb("#333333"))[#get-str(edu, "institution")]
          ]
          #let meta = ()
          #if get-str(edu, "date") != "" { meta.push(get-str(edu, "date")) }
          #if get-str(edu, "location") != "" { meta.push(get-str(edu, "location")) }
          #if meta.len() > 0 [
            #linebreak()
            #text(size: 8pt, fill: rgb("#555555"))[#meta.join(" • ")]
          ]
          #if "highlights" in edu and edu.highlights != none and edu.highlights.len() > 0 [
            #v(2pt)
            #list(
              indent: 2pt,
              body-indent: 4pt,
              spacing: 2pt,
              ..edu.highlights.map(hl => text(size: 8.1pt, fill: rgb("#333333"))[#hl])
            )
          ]
        ]
      ]
    ]
  ],
  block(stroke: (left: 0.75pt + rgb("#d9d9d9")), inset: (left: 14pt))[
    // Right Main Column
    #let has-summary = get-str(basics, "summary") != ""
    #if has-summary [
      #section-title("Professional Summary", first: true)
      #text(size: 9pt, fill: rgb("#262626"))[#get-str(basics, "summary")]
    ]

    #if "experience" in data and data.experience != none and data.experience.len() > 0 [
      #section-title("Work Experience", first: not has-summary)
      #for exp in data.experience [
        #block(
          breakable: false,
          stroke: (left: 1.25pt + rgb("#c8c8c8")),
          inset: (left: 10pt),
          below: 10pt,
        )[
          #grid(
            columns: (1fr, auto),
            gutter: 8pt,
            text(weight: "bold", size: 9.5pt, fill: primary)[
              #if get-str(exp, "title") != "" { get-str(exp, "title") } else { get-str(exp, "company") }
            ],
            text(size: 8.3pt, fill: rgb("#555555"))[#get-str(exp, "date")]
          )
          #let meta = ()
          #if get-str(exp, "title") != "" and get-str(exp, "company") != "" {
            meta.push(text(weight: "bold", fill: rgb("#333333"))[#get-str(exp, "company")])
          }
          #if get-str(exp, "location") != "" {
            meta.push(text(fill: rgb("#444444"))[#get-str(exp, "location")])
          }
          #if meta.len() > 0 [
            #v(1.5pt)
            #text(size: 8.6pt)[#meta.join([ • ])]
          ]
          #if "highlights" in exp and exp.highlights != none and exp.highlights.len() > 0 [
            #v(2pt)
            #list(
              indent: 3pt,
              body-indent: 4pt,
              spacing: 2.5pt,
              ..exp.highlights.map(hl => text(size: 8.8pt, fill: rgb("#262626"))[#hl])
            )
          ]
        ]
      ]
    ]

    #if "projects" in data and data.projects != none and data.projects.len() > 0 [
      #section-title("Projects")
      #for proj in data.projects [
        #block(breakable: false, below: 8pt)[
          #grid(
            columns: (1fr, auto),
            gutter: 8pt,
            [
              #text(weight: "bold", size: 9.4pt, fill: primary)[#get-str(proj, "name")]
              #if get-str(proj, "url") != "" [
                #h(5pt)
                #link(normalize-url(get-str(proj, "url")))[#text(size: 8pt, fill: accent)[#underline[#display-url(get-str(proj, "url"))]]]
              ]
            ],
            text(size: 8.3pt, fill: rgb("#555555"))[#get-str(proj, "date")]
          )
          #if "technologies" in proj and proj.technologies != none and proj.technologies.len() > 0 [
            #v(1pt)
            #text(style: "italic", size: 8.3pt, fill: rgb("#555555"))[#proj.technologies.join(", ")]
          ]
          #if "highlights" in proj and proj.highlights != none and proj.highlights.len() > 0 [
            #v(2pt)
            #list(
              indent: 3pt,
              body-indent: 4pt,
              spacing: 2.5pt,
              ..proj.highlights.map(hl => text(size: 8.8pt, fill: rgb("#262626"))[#hl])
            )
          ]
        ]
      ]
    ]

    #if "certifications" in data and data.certifications != none and data.certifications.len() > 0 [
      #section-title("Certifications")
      #grid(
        columns: (50%, 30%, 20%),
        row-gutter: 3pt,
        column-gutter: 6pt,
        ..data.certifications.map(cert => (
          text(weight: "bold", size: 8.8pt, fill: primary)[#get-str(cert, "name")],
          text(style: "italic", size: 8.6pt, fill: accent)[#get-str(cert, "issuer")],
          align(right, text(size: 8.4pt, fill: rgb("#555555"))[#get-str(cert, "date")])
        )).flatten()
      )
    ]
  ]
)
