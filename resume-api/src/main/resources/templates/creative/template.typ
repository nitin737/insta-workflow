#let data = json("data.json")
#let theme = json("theme.json")

#let get-str(dict, key, fallback: "") = {
  if key in dict and dict.at(key) != none { str(dict.at(key)) } else { fallback }
}

#let normalize-hex(raw, fallback) = {
  let cleaned = raw.trim().trim("#")
  if cleaned.len() == 6 or cleaned.len() == 3 { rgb("#" + cleaned) } else { rgb(fallback) }
}

#let primary = normalize-hex(get-str(theme, "primaryColor", fallback: "0f3d4c"), "#0f3d4c")
#let accent = normalize-hex(get-str(theme, "accentColor", fallback: "2ea3a3"), "#2ea3a3")
#let paper-size = if lower(get-str(theme, "pageSize", fallback: "LETTER")) == "a4" { "a4" } else { "us-letter" }
#let basics = if "basics" in data and data.basics != none { data.basics } else { (:) }

#set document(title: get-str(basics, "name", fallback: "Resume"))
#set page(
  paper: paper-size,
  margin: 0pt,
)
#set text(
  font: ("DejaVu Sans", "Liberation Sans", "Helvetica", "Arial"),
  size: 9pt,
  fill: rgb("#334155"),
)

#let normalize-url(u) = {
  if u.starts-with("http://") or u.starts-with("https://") { u } else { "https://" + u }
}

#let display-url(u) = {
  u.replace("https://", "").replace("http://", "")
}

#let sb-heading(title) = {
  v(14pt)
  text(size: 7.5pt, weight: "bold", tracking: 1.1pt, fill: accent)[#upper(title)]
  v(-4pt)
  line(length: 100%, stroke: 0.6pt + rgb("#ffffff").transparentize(75%))
  v(4pt)
}

#let main-heading(title) = {
  v(12pt)
  grid(
    columns: (14pt, auto, 1fr),
    align: horizon,
    column-gutter: 6pt,
    line(length: 14pt, stroke: 2.2pt + accent),
    text(size: 8.8pt, weight: "bold", tracking: 1pt, fill: primary)[#upper(title)],
    line(length: 100%, stroke: 0.6pt + rgb("#e2e8f0"))
  )
  v(5pt)
}

#grid(
  columns: (32%, 68%),
  rows: (100%,),
  // Sidebar
  block(
    fill: primary,
    width: 100%,
    height: 100%,
    inset: (top: 0.55in, left: 22pt, right: 18pt, bottom: 0.5in),
    [
      #text(size: 18.5pt, weight: "bold", fill: white)[#get-str(basics, "name", fallback: "Full Name")]
      #if get-str(basics, "title") != "" [
        #linebreak()
        #v(3pt)
        #text(size: 8.6pt, weight: "bold", tracking: 0.9pt, fill: accent)[#upper(get-str(basics, "title"))]
      ]
      #v(10pt)
      #line(length: 34pt, stroke: 2pt + accent)

      #sb-heading("Contact")
      #set text(size: 8pt, fill: rgb("#e2e8f0"))
      #if get-str(basics, "email") != "" [#link("mailto:" + get-str(basics, "email"))[#get-str(basics, "email")] \ #v(3pt)]
      #if get-str(basics, "phone") != "" [#get-str(basics, "phone") \ #v(3pt)]
      #if get-str(basics, "location") != "" [#get-str(basics, "location") \ #v(3pt)]
      #for field in ("linkedin", "github", "website") {
        let val = get-str(basics, field)
        if val != "" [#link(normalize-url(val))[#display-url(val)] \ #v(3pt)]
      }

      #if "skills" in data and data.skills != none and data.skills.len() > 0 [
        #sb-heading("Skills")
        #for (cat, val) in data.skills.pairs() [
          #text(size: 8pt, weight: "bold", fill: white)[#cat]
          #linebreak()
          #text(size: 7.9pt, fill: rgb("#cbd5e1"))[#if val != none { str(val) } else { "" }]
          #v(6pt)
        ]
      ]

      #if "certifications" in data and data.certifications != none and data.certifications.len() > 0 [
        #sb-heading("Certifications")
        #for cert in data.certifications [
          #text(size: 8pt, weight: "bold", fill: white)[#get-str(cert, "name")]
          #linebreak()
          #text(size: 7.6pt, fill: rgb("#cbd5e1"))[#get-str(cert, "issuer")#if get-str(cert, "date") != "" [ • #get-str(cert, "date")]]
          #v(5pt)
        ]
      ]
    ]
  ),
  // Main Column
  block(
    fill: white,
    width: 100%,
    inset: (top: 0.5in, left: 24pt, right: 0.5in, bottom: 0.5in),
    [
      #if get-str(basics, "summary") != "" [
        #main-heading("Profile")
        #text(size: 9pt)[#get-str(basics, "summary")]
      ]

      #if "experience" in data and data.experience != none and data.experience.len() > 0 [
        #main-heading("Experience")
        #for exp in data.experience [
          #block(breakable: false, below: 9pt)[
            #grid(
              columns: (1fr, auto),
              gutter: 8pt,
              text(weight: "bold", size: 9.6pt, fill: rgb("#0f172a"))[
                #if get-str(exp, "title") != "" { get-str(exp, "title") } else { get-str(exp, "company") }
              ],
              box(fill: rgb("#eef6f7"), inset: (x: 6pt, y: 2pt), radius: 8pt)[
                #text(size: 7.5pt, weight: "bold", fill: primary)[#get-str(exp, "date")]
              ]
            )
            #let meta = ()
            #if get-str(exp, "title") != "" and get-str(exp, "company") != "" { meta.push(text(weight: "bold", fill: accent)[#get-str(exp, "company")]) }
            #if get-str(exp, "location") != "" { meta.push(text(fill: rgb("#64748b"))[#get-str(exp, "location")]) }
            #if meta.len() > 0 [
              #v(1.5pt)
              #text(size: 8.4pt)[#meta.join([ • ])]
            ]
            #if "highlights" in exp and exp.highlights != none and exp.highlights.len() > 0 [
              #v(2.5pt)
              #list(
                marker: text(fill: accent)[•],
                indent: 3pt,
                body-indent: 5pt,
                spacing: 3pt,
                ..exp.highlights.map(hl => text(size: 8.7pt)[#hl])
              )
            ]
          ]
        ]
      ]

      #if "projects" in data and data.projects != none and data.projects.len() > 0 [
        #main-heading("Projects")
        #for proj in data.projects [
          #block(breakable: false, below: 8pt)[
            #grid(
              columns: (1fr, auto),
              gutter: 8pt,
              text(weight: "bold", size: 9.5pt, fill: rgb("#0f172a"))[#get-str(proj, "name")],
              text(size: 7.6pt, weight: "bold", fill: primary)[#get-str(proj, "date")]
            )
            #if "highlights" in proj and proj.highlights != none and proj.highlights.len() > 0 [
              #v(2pt)
              #list(
                marker: text(fill: accent)[•],
                indent: 3pt,
                body-indent: 5pt,
                spacing: 3pt,
                ..proj.highlights.map(hl => text(size: 8.7pt)[#hl])
              )
            ]
          ]
        ]
      ]

      #if "education" in data and data.education != none and data.education.len() > 0 [
        #main-heading("Education")
        #for edu in data.education [
          #block(breakable: false, below: 6pt)[
            #grid(
              columns: (1fr, auto),
              gutter: 8pt,
              text(weight: "bold", size: 9.4pt, fill: rgb("#0f172a"))[#get-str(edu, "degree")],
              text(size: 7.6pt, weight: "bold", fill: primary)[#get-str(edu, "date")]
            )
            #text(size: 8.4pt, fill: accent)[#get-str(edu, "institution")]#if get-str(edu, "location") != "" [ #text(size: 8.4pt, fill: rgb("#64748b"))[• #get-str(edu, "location")]]
          ]
        ]
      ]
    ]
  )
)
