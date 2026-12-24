#let data = json("data.json")
#let theme = json("theme.json")

#let get-str(dict, key, fallback: "") = {
  if key in dict and dict.at(key) != none { str(dict.at(key)) } else { fallback }
}

#let normalize-hex(raw, fallback) = {
  let cleaned = raw.trim().trim("#")
  if cleaned.len() == 6 or cleaned.len() == 3 { rgb("#" + cleaned) } else { rgb(fallback) }
}

#let primary = normalize-hex(get-str(theme, "primaryColor", fallback: "2b5b7a"), "#2b5b7a")
#let accent = normalize-hex(get-str(theme, "accentColor", fallback: "e6eff4"), "#e6eff4")
#let font-size-raw = get-str(theme, "fontSize", fallback: "9.2pt")
#let paper-size = if lower(get-str(theme, "pageSize", fallback: "LETTER")) == "a4" { "a4" } else { "us-letter" }
#let basics = if "basics" in data and data.basics != none { data.basics } else { (:) }

#set document(title: get-str(basics, "name", fallback: "Resume"))
#set page(
  paper: paper-size,
  margin: (top: 0.45in, bottom: 0.5in, left: 0.55in, right: 0.55in),
  footer: context {
    align(right, text(size: 7.5pt, fill: rgb("#777777"))[
      Page #counter(page).display() of #counter(page).final().first()
    ])
  }
)
#set text(
  font: ("DejaVu Sans", "Liberation Sans", "Helvetica", "Arial"),
  size: 9.2pt,
  fill: rgb("#1a1a1a"),
)
#set par(leading: 0.55em)

#let section-bar(title) = {
  v(9pt)
  block(
    width: 100%,
    fill: accent,
    stroke: (left: 3pt + primary),
    inset: (x: 7pt, y: 3.5pt),
    sticky: true,
    text(size: 9.2pt, weight: "bold", tracking: 0.7pt, upper(title))
  )
  v(4pt)
}

#let normalize-url(u) = {
  if u.starts-with("http://") or u.starts-with("https://") { u } else { "https://" + u }
}

#let display-url(u) = {
  u.replace("https://", "").replace("http://", "")
}

// Header
#align(center)[
  #text(size: 20pt, weight: "bold", tracking: 0.8pt, fill: rgb("#111111"))[#upper(get-str(basics, "name", fallback: "Full Name"))]
  #if get-str(basics, "title") != "" [
    #linebreak()
    #v(2pt)
    #text(size: 10.5pt, fill: primary)[#get-str(basics, "title")]
  ]
  #v(4pt)
  #line(length: 100%, stroke: 1pt + primary)
  #v(4pt)
  #let contact-parts = ()
  #if get-str(basics, "email") != "" {
    contact-parts.push(link("mailto:" + get-str(basics, "email"))[#text(fill: primary)[#get-str(basics, "email")]])
  }
  #if get-str(basics, "phone") != "" {
    contact-parts.push([#get-str(basics, "phone")])
  }
  #if get-str(basics, "location") != "" {
    contact-parts.push([#get-str(basics, "location")])
  }
  #for field in ("linkedin", "github", "website") {
    let val = get-str(basics, field)
    if val != "" {
      contact-parts.push(link(normalize-url(val))[#text(fill: primary)[#display-url(val)]])
    }
  }
  #text(size: 8.6pt, fill: rgb("#444444"))[
    #contact-parts.join(text(fill: rgb("#999999"))[  |  ])
  ]
]

// Summary
#if get-str(basics, "summary") != "" [
  #section-bar("Summary")
  #text(size: 9.2pt, fill: rgb("#222222"))[#get-str(basics, "summary")]
]

// Work Experience
#if "experience" in data and data.experience != none and data.experience.len() > 0 [
  #section-bar("Work Experience")
  #for exp in data.experience [
    #block(breakable: false, below: 7pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(weight: "bold", size: 9.6pt, fill: rgb("#111111"))[
          #if get-str(exp, "title") != "" { get-str(exp, "title") } else { get-str(exp, "company") }
        ],
        text(size: 8.6pt, fill: rgb("#444444"))[#get-str(exp, "date")]
      )
      #let meta-items = ()
      #if get-str(exp, "title") != "" and get-str(exp, "company") != "" {
        meta-items.push(text(weight: "bold", fill: primary)[#get-str(exp, "company")])
      }
      #if get-str(exp, "location") != "" {
        meta-items.push(text(fill: rgb("#444444"))[#get-str(exp, "location")])
      }
      #if meta-items.len() > 0 [
        #v(1pt)
        #text(size: 8.8pt)[#meta-items.join([ • ])]
      ]
      #if "highlights" in exp and exp.highlights != none and exp.highlights.len() > 0 [
        #v(2pt)
        #list(
          indent: 4pt,
          body-indent: 5pt,
          spacing: 3pt,
          ..exp.highlights.map(hl => text(size: 9pt, fill: rgb("#222222"))[#hl])
        )
      ]
    ]
  ]
]

// Key Skills
#if "skills" in data and data.skills != none and data.skills.len() > 0 [
  #section-bar("Key Skills")
  #grid(
    columns: (26%, 1fr),
    row-gutter: 3.5pt,
    column-gutter: 8pt,
    ..data.skills.pairs().map(((cat, val)) => (
      text(weight: "bold", size: 9pt, fill: rgb("#111111"))[#cat],
      text(size: 9pt, fill: rgb("#222222"))[#if val != none { str(val) } else { "" }]
    )).flatten()
  )
]

// Projects
#if "projects" in data and data.projects != none and data.projects.len() > 0 [
  #section-bar("Projects")
  #for proj in data.projects [
    #block(breakable: false, below: 7pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        [
          #text(weight: "bold", size: 9.6pt, fill: rgb("#111111"))[#get-str(proj, "name")]
          #if get-str(proj, "url") != "" [
            #h(5pt)
            #link(normalize-url(get-str(proj, "url")))[#text(size: 8.4pt, fill: primary)[#display-url(get-str(proj, "url"))]]
          ]
        ],
        text(size: 8.6pt, fill: rgb("#444444"))[#get-str(proj, "date")]
      )
      #if "technologies" in proj and proj.technologies != none and proj.technologies.len() > 0 [
        #v(1pt)
        #text(style: "italic", size: 8.6pt, fill: rgb("#555555"))[#proj.technologies.join(", ")]
      ]
      #if "highlights" in proj and proj.highlights != none and proj.highlights.len() > 0 [
        #v(2pt)
        #list(
          indent: 4pt,
          body-indent: 5pt,
          spacing: 3pt,
          ..proj.highlights.map(hl => text(size: 9pt, fill: rgb("#222222"))[#hl])
        )
      ]
    ]
  ]
]

// Education
#if "education" in data and data.education != none and data.education.len() > 0 [
  #section-bar("Education")
  #for edu in data.education [
    #block(breakable: false, below: 6pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(weight: "bold", size: 9.5pt, fill: rgb("#111111"))[#get-str(edu, "degree")],
        text(size: 8.6pt, fill: rgb("#444444"))[#get-str(edu, "date")]
      )
      #let edu-meta = ()
      #if get-str(edu, "institution") != "" { edu-meta.push(get-str(edu, "institution")) }
      #if get-str(edu, "location") != "" { edu-meta.push(get-str(edu, "location")) }
      #if edu-meta.len() > 0 [
        #v(1pt)
        #text(size: 8.8pt, fill: rgb("#444444"))[#edu-meta.join(" • ")]
      ]
      #if "highlights" in edu and edu.highlights != none and edu.highlights.len() > 0 [
        #v(2pt)
        #list(
          indent: 4pt,
          body-indent: 5pt,
          spacing: 2.5pt,
          ..edu.highlights.map(hl => text(size: 8.9pt, fill: rgb("#222222"))[#hl])
        )
      ]
    ]
  ]
]

// Certifications
#if "certifications" in data and data.certifications != none and data.certifications.len() > 0 [
  #section-bar("Certifications")
  #grid(
    columns: (50%, 32%, 18%),
    row-gutter: 3.5pt,
    column-gutter: 6pt,
    ..data.certifications.map(cert => (
      text(weight: "bold", size: 9pt, fill: rgb("#111111"))[#get-str(cert, "name")],
      text(style: "italic", size: 9pt, fill: rgb("#555555"))[#get-str(cert, "issuer")],
      align(right, text(size: 8.8pt, fill: rgb("#444444"))[#get-str(cert, "date")])
    )).flatten()
  )
]
