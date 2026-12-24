#let data = json("data.json")
#let theme = json("theme.json")

#let get-str(dict, key, fallback: "") = {
  if key in dict and dict.at(key) != none { str(dict.at(key)) } else { fallback }
}

#let normalize-hex(raw, fallback) = {
  let cleaned = raw.trim().trim("#")
  if cleaned.len() == 6 or cleaned.len() == 3 { rgb("#" + cleaned) } else { rgb(fallback) }
}

#let primary = normalize-hex(get-str(theme, "primaryColor", fallback: "1c2541"), "#1c2541")
#let accent = normalize-hex(get-str(theme, "accentColor", fallback: "8b6f47"), "#8b6f47")
#let paper-size = if lower(get-str(theme, "pageSize", fallback: "LETTER")) == "a4" { "a4" } else { "us-letter" }
#let basics = if "basics" in data and data.basics != none { data.basics } else { (:) }

#set document(title: get-str(basics, "name", fallback: "Resume"))
#set page(
  paper: paper-size,
  margin: (top: 0.5in, bottom: 0.55in, left: 0.6in, right: 0.6in),
  footer: context {
    align(center, text(size: 7.5pt, fill: rgb("#6b7280"))[
      #counter(page).display() of #counter(page).final().first()
    ])
  }
)
#set text(
  font: ("Georgia", "Liberation Serif", "Times New Roman"),
  size: 9.4pt,
  fill: rgb("#24292f"),
)
#set par(leading: 0.56em)

#let sec-title(title) = {
  v(10pt)
  block(width: 100%, sticky: true)[
    #text(size: 9.2pt, weight: "bold", tracking: 0.9pt, fill: primary)[#upper(title)]
    #v(-4pt)
    #line(length: 100%, stroke: 0.9pt + primary)
  ]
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
  #text(size: 21pt, weight: "bold", tracking: 1.4pt, fill: primary)[#upper(get-str(basics, "name", fallback: "Full Name"))]
  #if get-str(basics, "title") != "" [
    #linebreak()
    #v(2pt)
    #text(size: 10pt, style: "italic", fill: accent)[#get-str(basics, "title")]
  ]
  #v(4pt)
  #let parts = ()
  #if get-str(basics, "location") != "" { parts.push([#get-str(basics, "location")]) }
  #if get-str(basics, "email") != "" { parts.push(link("mailto:" + get-str(basics, "email"))[#get-str(basics, "email")]) }
  #if get-str(basics, "phone") != "" { parts.push([#get-str(basics, "phone")]) }
  #for field in ("linkedin", "github", "website") {
    let val = get-str(basics, field)
    if val != "" { parts.push(link(normalize-url(val))[#display-url(val)]) }
  }
  #text(size: 8.4pt, fill: rgb("#525866"))[#parts.join(text(fill: accent)[  •  ])]
  #v(4pt)
  #line(length: 100%, stroke: 1.2pt + primary)
  #v(-5pt)
  #line(length: 100%, stroke: 0.5pt + primary)
]

#if get-str(basics, "summary") != "" [
  #sec-title("Executive Profile")
  #par(justify: true)[#text(size: 9.2pt)[#get-str(basics, "summary")]]
]

#if "experience" in data and data.experience != none and data.experience.len() > 0 [
  #sec-title("Professional Experience")
  #for exp in data.experience [
    #block(breakable: false, below: 8pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(weight: "bold", size: 9.6pt, fill: rgb("#111827"))[
          #if get-str(exp, "company") != "" { get-str(exp, "company") } else { get-str(exp, "title") }
        ],
        text(size: 8.6pt, style: "italic", fill: rgb("#525866"))[#get-str(exp, "date")]
      )
      #if (get-str(exp, "company") != "" and get-str(exp, "title") != "") or get-str(exp, "location") != "" [
        #grid(
          columns: (1fr, auto),
          gutter: 8pt,
          text(size: 9pt, style: "italic", fill: primary)[
            #if get-str(exp, "company") != "" and get-str(exp, "title") != "" { get-str(exp, "title") }
          ],
          text(size: 8.5pt, fill: rgb("#525866"))[#get-str(exp, "location")]
        )
      ]
      #if "highlights" in exp and exp.highlights != none and exp.highlights.len() > 0 [
        #v(2pt)
        #list(
          indent: 5pt,
          body-indent: 5pt,
          spacing: 3pt,
          ..exp.highlights.map(hl => text(size: 9pt)[#hl])
        )
      ]
    ]
  ]
]

#if "education" in data and data.education != none and data.education.len() > 0 [
  #sec-title("Education")
  #for edu in data.education [
    #block(breakable: false, below: 6pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(weight: "bold", size: 9.5pt, fill: rgb("#111827"))[
          #if get-str(edu, "institution") != "" { get-str(edu, "institution") } else { get-str(edu, "degree") }
        ],
        text(size: 8.6pt, style: "italic", fill: rgb("#525866"))[#get-str(edu, "date")]
      )
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(size: 9pt, style: "italic", fill: primary)[
          #get-str(edu, "degree")#if get-str(edu, "gpa") != "" [ — GPA: #get-str(edu, "gpa")]
        ],
        text(size: 8.5pt, fill: rgb("#525866"))[#get-str(edu, "location")]
      )
    ]
  ]
]

#if "skills" in data and data.skills != none and data.skills.len() > 0 [
  #sec-title("Core Competencies & Skills")
  #grid(
    columns: (27%, 1fr),
    row-gutter: 3.5pt,
    column-gutter: 8pt,
    ..data.skills.pairs().map(((cat, val)) => (
      text(weight: "bold", size: 9pt, fill: rgb("#111827"))[#cat],
      text(size: 9pt)[#if val != none { str(val) } else { "" }]
    )).flatten()
  )
]

#if "projects" in data and data.projects != none and data.projects.len() > 0 [
  #sec-title("Selected Initiatives & Projects")
  #for proj in data.projects [
    #block(breakable: false, below: 6pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(weight: "bold", size: 9.5pt, fill: rgb("#111827"))[#get-str(proj, "name")],
        text(size: 8.6pt, style: "italic", fill: rgb("#525866"))[#get-str(proj, "date")]
      )
      #if "highlights" in proj and proj.highlights != none and proj.highlights.len() > 0 [
        #v(2pt)
        #list(
          indent: 5pt,
          body-indent: 5pt,
          spacing: 3pt,
          ..proj.highlights.map(hl => text(size: 9pt)[#hl])
        )
      ]
    ]
  ]
]

#if "certifications" in data and data.certifications != none and data.certifications.len() > 0 [
  #sec-title("Certifications & Credentials")
  #for cert in data.certifications [
    #grid(
      columns: (1fr, auto),
      gutter: 8pt,
      [
        #text(weight: "bold", size: 9pt, fill: rgb("#111827"))[#get-str(cert, "name")]
        #if get-str(cert, "issuer") != "" [
          #text(style: "italic", size: 9pt, fill: rgb("#525866"))[, #get-str(cert, "issuer")]
        ]
      ],
      text(size: 8.5pt, style: "italic", fill: rgb("#525866"))[#get-str(cert, "date")]
    )
    #v(2pt)
  ]
]
