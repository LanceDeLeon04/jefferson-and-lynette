// Printable lists by role. Pure data only: the admin draws it, prints it and exports it.
import { PARTS } from './entourage-data.js'
import { nameKey, peopleIn, personRef } from './sponsors.js'

const ROLE = { parents: 'Parent', principal: 'Principal Sponsor', secondary: 'Secondary Sponsor' }

// rows: review(...).rows · tableOf(personRef): table name or ''
export function buildLists(entourage, guests, rows, tableOf) {
  const byKey = new Map(rows.map(r => [r.key, r])), byId = new Map(guests.map(g => [g.id, g])), used = new Set()
  const info = (p, name) => {
    const g = p && byId.get(p.id)
    return { name, status: g ? (g.attending ? 'Attending' : 'Declined') : 'No reply', table: g?.attending ? tableOf(personRef(p)) : '' }
  }
  const sections = Object.keys(PARTS).map(part => ({
    key: part, title: PARTS[part],
    groups: entourage.filter(g => g.part === part).map(g => ({
      title: g.title || PARTS[part],
      people: g.items.flatMap(i => i.split(/\s*&\s*/)).map(n => n.trim()).filter(n => nameKey(n) && !/^(to be announced|tba|tbd)$/i.test(n)).map(name => {
        const r = byKey.get(nameKey(name)), p = r && (r.linked || r.sure === 2) ? r.person : null
        if (p) used.add(personRef(p))
        return { ...info(p, name), role: g.title || ROLE[part] }
      })
    })).filter(g => g.people.length)
  })).filter(s => s.groups.length)
  // everyone else who replied, including companions
  const others = peopleIn(guests).filter(p => !used.has(personRef(p))).map(p => ({ ...info(p, p.name), role: p.k ? 'Companion of ' + byId.get(p.id).name : byId.get(p.id).type === 'guest' ? 'Guest' : ROLE[byId.get(p.id).type === 'parent' ? 'parents' : byId.get(p.id).type] }))
    .sort((a, b) => a.name.localeCompare(b.name))
  if (others.length) sections.push({ key: 'guests', title: 'Guests & companions', groups: [{ title: 'Guests & companions', people: others }] })
  return sections
}
