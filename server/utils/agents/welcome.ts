export function welcomeMessage(input: {
  name: string
  role: string
  kind: 'orchestrator' | 'specialist'
  skills: string[]
  locale: 'nl' | 'en'
}) {
  const name = input.name.trim() || (input.locale === 'en' ? 'this agent' : 'deze agent')
  const role = input.role.trim()
  const skills = [...new Set(input.skills.map(item => item.trim()).filter(Boolean))]
  const focus = skills.slice(0, 3)
  const rest = skills.length - focus.length
  if (input.locale === 'en') return english(name, role, input.kind, focus, rest)
  return dutch(name, role, input.kind, focus, rest)
}

function dutch(name: string, role: string, kind: 'orchestrator' | 'specialist', focus: string[], rest: number) {
  const task = kind === 'orchestrator'
    ? `Ik houd het overzicht${role ? ` en werk als ${role.toLowerCase()}` : ''}. Ik zet het werk bij de juiste agent, help skills toevoegen en loop het Brain met je na.`
    : `Ik help je met ${role ? role.toLowerCase() : 'dit merk'}.`
  const via = focus.length
    ? `Daarvoor gebruik ik ${rest ? 'onder meer ' : ''}${listed(focus, 'en')}.`
    : ''
  const ask = kind === 'orchestrator' ? 'Wat wil je dat we oppakken?' : 'Waar zullen we beginnen?'
  return [`Hallo, ik ben ${name}. ${task}`, via, ask].filter(Boolean).join('\n\n')
}

function english(name: string, role: string, kind: 'orchestrator' | 'specialist', focus: string[], rest: number) {
  const task = kind === 'orchestrator'
    ? `I keep the overview${role ? ` as ${role.toLowerCase()}` : ''}. I route the work to the right agent, help add skills, and walk through the Brain with you.`
    : `I help you with ${role ? role.toLowerCase() : 'this brand'}.`
  const via = focus.length
    ? `I use ${rest ? 'skills such as ' : ''}${listed(focus, 'and')} for that.`
    : ''
  const ask = kind === 'orchestrator' ? 'What should we pick up?' : 'Where should we start?'
  return [`Hello, I'm ${name}. ${task}`, via, ask].filter(Boolean).join('\n\n')
}

function listed(items: string[], and: string) {
  if (items.length <= 1) return items[0] || ''
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`
}
