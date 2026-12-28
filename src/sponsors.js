// Sponsors & parents: who on the entourage list is already in the RSVPs, and who still needs adding.
// Pure functions only (no DOM, no database) so the matching rules are easy to read and test.

export const PART_TYPE = { parents: 'parent', principal: 'principal', secondary: 'secondary' }

const TITLES = new Set('mr mrs ms miss dr atty engr hon col kap msg ssg sgt lt 1lt 2lt cpt capt maj ret jr sr ii iii iv sir maam tito tita ninong ninang'.split(' '))

// Name words without titles, initials, "(notes)" or accents.
export const words = n => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !TITLES.has(w))
export const nameKey = n => words(n).join('')   // "Lance Win B. De Leon" = "Lancewin De Leon"

// 2 = same name, 1 = probably the same person (please check), 0 = different
export function score(a, b) {
  const x = words(a), y = words(b)
  if (!x.length || !y.length) return 0
  if (x.join('') === y.join('')) return 2
  if (x.length < 2 || y.length < 2) return 0
  const [s, l] = x.length <= y.length ? [x, y] : [y, x]
  if (s.every(w => l.includes(w))) return 1
  const f = x[0], g = y[0]
  return x.at(-1) === y.at(-1) && Math.min(f.length, g.length) >= 3 && (f.startsWith(g) || g.startsWith(f)) ? 1 : 0
}

// One entry per person: couples ("A & B") are split, placeholders skipped, repeats merged.
export function sponsorList(entourage) {
  const out = [], seen = new Set()
  for (const part of Object.keys(PART_TYPE))
    for (const grp of entourage.filter(g => g.part === part))
      for (const item of grp.items)
        for (const raw of item.split(/\s*&\s*/)) {
          const name = raw.replace(/\([^)]*\)/g, '').trim(), key = nameKey(name)
          if (!key || seen.has(key) || /^(to be announced|tba|tbd)$/i.test(name)) continue
          seen.add(key); out.push({ key, name, part, type: PART_TYPE[part], group: grp.title })
        }
  return out
}

// Every named person in the replies (the person who replied and their companions).
export const peopleIn = guests => guests.flatMap(g => [{ id: g.id, k: 0, name: g.name }, ...(g.comps || []).map((c, i) => ({ id: g.id, k: i + 1, name: (c.name || '').trim() })).filter(p => p.name)])
export const personRef = p => p.id + ':' + p.k

// links: { sponsorKey: { id: rsvpId | null, name, auto } } (saved inside the seating plan record)
export function review(entourage, guests, links = {}) {
  const list = sponsorList(entourage), people = peopleIn(guests), byId = new Map(guests.map(g => [g.id, g]))
  const claimed = new Set(), autoIds = new Set(Object.values(links).filter(l => l.auto).map(l => l.id))
  const rows = list.map(s => {
    const l = links[s.key], linked = !!l && (l.id == null || byId.has(l.id))
    const row = { ...s, linked, auto: linked && !!l.auto, person: null, sure: 0, replacement: null }
    if (linked && l.id != null) {
      row.person = people.find(p => p.id === l.id && nameKey(p.name) === nameKey(l.name)) || people.find(p => p.id === l.id && p.k === 0)
      claimed.add(personRef(row.person))
    }
    return row
  })
  // exact names claim their reply first, so a near-namesake can't take it
  for (const want of [2, 1])
    for (const r of rows) {
      if (r.linked || r.person) continue
      const p = people.find(p => !claimed.has(personRef(p)) && score(r.name, p.name) === want)
      if (p) { r.person = p; r.sure = want; claimed.add(personRef(p)) }
    }
  // added automatically, then replied through the invitation: their own reply should replace ours
  for (const r of rows) if (r.auto) {
    const p = people.find(p => p.k === 0 && p.id !== r.person.id && !autoIds.has(p.id) && !claimed.has(personRef(p)) && score(r.name, p.name) === 2)
    if (p) { r.replacement = p; claimed.add(personRef(p)) }
  }
  return { rows, people, pending: rows.filter(r => !r.linked || r.replacement).length }
}

// Principal sponsor couples ("A & B" on the entourage list): rsvpId -> { i: couple number, pos: place in the couple }
export function couples(entourage, rows) {
  const map = new Map(), byKey = new Map(rows.map(r => [r.key, r]))
  let i = 0
  for (const g of entourage.filter(g => g.part === 'principal'))
    for (const item of g.items) {
      const names = item.split(/\s*&\s*/).filter(Boolean)
      if (names.length < 2) continue
      names.forEach((n, pos) => { const r = byKey.get(nameKey(n)); if (r?.person && (r.linked || r.sure === 2) && !map.has(r.person.id)) map.set(r.person.id, { i, pos }) })
      i++
    }
  return map
}

// Secondary sponsor roles: "rsvpId:place" -> { i: role number, pos: place in the role, title }
export function roles(entourage, rows) {
  const map = new Map(), byKey = new Map(rows.map(r => [r.key, r])), titles = []
  for (const g of entourage.filter(g => g.part === 'secondary')) {
    const title = g.title || 'Secondary Sponsor'
    if (!titles.includes(title)) titles.push(title)
    g.items.flatMap(x => x.split(/\s*&\s*/)).forEach((n, pos) => {
      const r = byKey.get(nameKey(n))
      if (r?.person && (r.linked || r.sure === 2) && !map.has(personRef(r.person))) map.set(personRef(r.person), { i: titles.indexOf(title), pos, title })
    })
  }
  return map
}

// one colour per role, chosen to stay apart from each other
const ROLE_COLORS = ['#e6194b', '#3cb44b', '#ffd11a', '#4363d8', '#f58231', '#911eb4', '#2fc4d6', '#f032e6', '#9acd32', '#f7a1c4', '#00807a', '#b08cff', '#9a6324', '#808000', '#000075', '#808080']
export const roleColor = i => ROLE_COLORS[i % ROLE_COLORS.length]
