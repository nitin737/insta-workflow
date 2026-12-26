#let data = json("data.json")
#let theme = json("theme.json")

#let get-str(dict, key, fallback: "") = {
  if key in dict and dict.at(key) != none { str(dict.at(key)) } else { fallback }
}

#let normalize-hex(raw, fallback) = {
  let cleaned = raw.trim().trim("#")
  if cleaned.len() == 6 or cleaned.len() == 3 { rgb("#" + cleaned) } else { rgb(fallback) }
}

#let primary = normalize-hex(get-str(theme, "primaryColor", fallback: "0f172a"), "#0f172a")
#let accent = normalize-hex(get-str(theme, "accentColor", fallback: "1d4ed8"), "#1d4ed8")
#let paper-size = if lower(get-str(theme, "pageSize", fallback: "LETTER")) == "a4" { "a4" } else { "us-letter" }
#let basics = if "basics" in data and data.basics != none { data.basics } else { (:) }

#set document(title: get-str(basics, "name", fallback: "Resume"))
#set page(
  paper: paper-size,
  margin: (top: 0.38in, bottom: 0.38in, left: 0.46in, right: 0.46in),
)
#set text(
  font: ("DejaVu Sans", "Liberation Sans", "Helvetica", "Arial"),
  size: 8.6pt,
  fill: rgb("#1f2937"),
)
#set par(leading: 0.48em)

#let normalize-url(u) = {
  if u.starts-with("http://") or u.starts-with("https://") { u } else { "https://" + u }
}

#let display-url(u) = {
  u.replace("https://", "").replace("http://", "")
}

#let sec-title(title) = {
  v(7pt)
  block(width: 100%, sticky: true)[
    #text(size: 9pt, weight: "bold", tracking: 0.5pt, fill: primary)[#upper(title)]
    #v(-4.5pt)
    #line(length: 100%, stroke: 0.8pt + primary)
  ]
  v(3pt)
}

// Header
#align(center)[
  #text(size: 19pt, weight: "bold", fill: primary)[#get-str(basics, "name", fallback: "Full Name")]
  #if get-str(basics, "title") != "" [
    #linebreak()
    #v(1pt)
    #text(size: 9pt, weight: "bold", fill: accent)[#get-str(basics, "title")]
  ]
  #v(2pt)
  #let parts = ()
  #if get-str(basics, "phone") != "" { parts.push([#get-str(basics, "phone")]) }
  #if get-str(basics, "email") != "" { parts.push(link("mailto:" + get-str(basics, "email"))[#underline[#get-str(basics, "email")]]) }
  #for field in ("linkedin", "github", "website") {
    let val = get-str(basics, field)
    if val != "" { parts.push(link(normalize-url(val))[#underline[#display-url(val)]]) }
  }
  #if get-str(basics, "location") != "" { parts.push([#get-str(basics, "location")]) }
  #text(size: 8pt, fill: rgb("#4b5563"))[#parts.join([  |  ])]
]

#if get-str(basics, "summary") != "" [
  #sec-title("Summary")
  #text(size: 8.4pt)[#get-str(basics, "summary")]
]

#if "skills" in data and data.skills != none and data.skills.len() > 0 [
  #sec-title("Technical Skills")
  #for (cat, val) in data.skills.pairs() [
    #text(size: 8.4pt, weight: "bold", fill: primary)[#cat:] #text(size: 8.4pt)[#if val != none { str(val) } else { "" }] \
  ]
]

#if "experience" in data and data.experience != none and data.experience.len() > 0 [
  #sec-title("Experience")
  #for exp in data.experience [
    #block(breakable: false, below: 5pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(weight: "bold", size: 8.9pt, fill: primary)[
          #if get-str(exp, "title") != "" { get-str(exp, "title") } else { get-str(exp, "company") }
        ],
        text(size: 8.1pt, weight: "bold", fill: primary)[#get-str(exp, "date")]
      )
      #if (get-str(exp, "title") != "" and get-str(exp, "company") != "") or get-str(exp, "location") != "" [
        #grid(
          columns: (1fr, auto),
          gutter: 8pt,
          text(size: 8.2pt, style: "italic", fill: rgb("#4b5563"))[
            #if get-str(exp, "title") != "" and get-str(exp, "company") != "" { get-str(exp, "company") }
          ],
          text(size: 8.2pt, style: "italic", fill: rgb("#4b5563"))[#get-str(exp, "location")]
        )
      ]
      #if "highlights" in exp and exp.highlights != none and exp.highlights.len() > 0 [
        #v(1.5pt)
        #list(
          indent: 3pt,
          body-indent: 4pt,
          spacing: 2pt,
          ..exp.highlights.map(hl => text(size: 8.3pt)[#hl])
        )
      ]
    ]
  ]
]

#if "projects" in data and data.projects != none and data.projects.len() > 0 [
  #sec-title("Projects")
  #for proj in data.projects [
    #block(breakable: false, below: 4.5pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        [
          #text(weight: "bold", size: 8.9pt, fill: primary)[#get-str(proj, "name")]
          #if "technologies" in proj and proj.technologies != none and proj.technologies.len() > 0 [
            #text(size: 8.1pt, style: "italic", fill: rgb("#4b5563"))[ | #proj.technologies.join(", ")]
          ]
        ],
        text(size: 8.1pt, weight: "bold", fill: primary)[#get-str(proj, "date")]
      )
      #if "highlights" in proj and proj.highlights != none and proj.highlights.len() > 0 [
        #v(1.5pt)
        #list(
          indent: 3pt,
          body-indent: 4pt,
          spacing: 2pt,
          ..proj.highlights.map(hl => text(size: 8.3pt)[#hl])
        )
      ]
    ]
  ]
]

#if "education" in data and data.education != none and data.education.len() > 0 [
  #sec-title("Education")
  #for edu in data.education [
    #block(breakable: false, below: 4pt)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(weight: "bold", size: 8.9pt, fill: primary)[
          #if get-str(edu, "institution") != "" { get-str(edu, "institution") } else { get-str(edu, "degree") }
        ],
        text(size: 8.1pt, weight: "bold", fill: primary)[#get-str(edu, "date")]
      )
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        text(size: 8.2pt, style: "italic", fill: rgb("#4b5563"))[
          #get-str(edu, "degree")#if get-str(edu, "gpa") != "" [ — GPA: #get-str(edu, "gpa")]
        ],
        text(size: 8.2pt, style: "italic", fill: rgb("#4b5563"))[#get-str(edu, "location")]
      )
    ]
  ]
]

#if "certifications" in data and data.certifications != none and data.certifications.len() > 0 [
  #sec-title("Certifications")
  #for cert in data.certifications [
    #grid(
      columns: (1fr, auto),
      gutter: 8pt,
      [#text(weight: "bold", size: 8.3pt, fill: primary)[#get-str(cert, "name")]#if get-str(cert, "issuer") != "" [ — #get-str(cert, "issuer")]],
      text(size: 8.1pt, weight: "bold", fill: primary)[#get-str(cert, "date")]
    )
    #v(1.5pt)
  ]
]
