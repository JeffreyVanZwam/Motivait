import type { SkillProposal } from './author'

export function skillChoice(text: string): 'merge' | 'separate' | 'stop' | null {
  const value = text.trim().toLowerCase()
  if (!value) return null
  const merge = /\b(samenvoeg|voeg samen|merge|combineer)\b/.test(value)
  const separate = /\b(aparte|apart|twee skills|nieuwe skill|maak aan|maak een aparte|doorgaan|ga door|separate)\b/.test(value)
  const stop = /\b(annuleer|stop|laat maar|niet doen|cancel|discard)\b/.test(value)
  if (merge && !separate) return 'merge'
  if (separate && !merge) return 'separate'
  if (stop && !merge && !separate) return 'stop'
  return null
}

export function createdReport(input: { locale: 'nl' | 'en', name: string, description: string, toolIds: string[], linked: string | null }) {
  const tools = input.toolIds.length ? input.toolIds.join(', ') : (input.locale === 'en' ? 'none' : 'geen')
  if (input.locale === 'en') {
    return [
      `I added “${input.name}” to the skill list.`,
      input.description,
      'Done:',
      `- The skill is in the catalog.`,
      `- Tools: ${tools}.`,
      input.linked ? `- Linked to ${input.linked}.` : '- Not linked to an agent.',
      'Not done:',
      '- Existing skills were left as they were.',
    ].join('\n')
  }
  return [
    `Ik heb “${input.name}” aan de skilllijst toegevoegd.`,
    input.description,
    'Wel gedaan:',
    '- De skill staat in de catalogus.',
    `- Tools: ${tools}.`,
    input.linked ? `- Gekoppeld aan ${input.linked}.` : '- Niet aan een agent gekoppeld.',
    'Niet gedaan:',
    '- Bestaande skills zijn ongewijzigd gebleven.',
  ].join('\n')
}

export function similarReport(input: { locale: 'nl' | 'en', filename: string, proposal: SkillProposal }) {
  const similar = input.proposal.similar
  const name = similar?.name || ''
  const kind = similar?.kind === 'standard'
    ? (input.locale === 'en' ? 'standard skill' : 'standaardskill')
    : (input.locale === 'en' ? 'your own skill' : 'eigen skill')
  if (input.locale === 'en') {
    return [
      `I read ${input.filename}. I have not added a skill yet.`,
      `A skill that covers the same job already exists: “${name}” (${kind}).`,
      input.proposal.overlap ? `Overlap: ${input.proposal.overlap}` : '',
      input.proposal.differences ? `Difference: ${input.proposal.differences}` : '',
      'Done:',
      '- I compared the document with the skills already in the list.',
      'Not done:',
      '- Nothing was added to the skill list.',
      '- No existing skill was changed.',
      '- Nothing was linked to an agent.',
      'You can make a separate skill, merge it with the existing one, or stop.',
    ].filter(Boolean).join('\n')
  }
  return [
    `Ik heb ${input.filename} gelezen. Ik heb nog geen skill toegevoegd.`,
    `Er bestaat al een skill voor dezelfde taak: “${name}” (${kind}).`,
    input.proposal.overlap ? `Overlap: ${input.proposal.overlap}` : '',
    input.proposal.differences ? `Verschil: ${input.proposal.differences}` : '',
    'Wel gedaan:',
    '- Ik heb het document vergeleken met de skills die er al zijn.',
    'Niet gedaan:',
    '- Er is niets aan de skilllijst toegevoegd.',
    '- Geen bestaande skill is gewijzigd.',
    '- Er is niets aan een agent gekoppeld.',
    'Je kunt een aparte skill maken, samenvoegen met de bestaande, of stoppen.',
  ].filter(Boolean).join('\n')
}

export function mergedReport(input: { locale: 'nl' | 'en', name: string, kind: 'standard' | 'custom' }) {
  if (input.locale === 'en') {
    return [
      `I merged the document into “${input.name}”.`,
      'Done:',
      input.kind === 'standard'
        ? `- This brand now uses the merged text wherever “${input.name}” is linked.`
        : `- The instructions of “${input.name}” now include the document.`,
      'Not done:',
      '- I did not add a second skill.',
      '- I did not link the skill to an extra agent.',
    ].join('\n')
  }
  return [
    `Ik heb het document samengevoegd met “${input.name}”.`,
    'Wel gedaan:',
    input.kind === 'standard'
      ? `- Dit merk gebruikt de samengevoegde tekst waar “${input.name}” gekoppeld is.`
      : `- De instructies van “${input.name}” bevatten nu ook het document.`,
    'Niet gedaan:',
    '- Er is geen tweede skill gemaakt.',
    '- De skill is niet aan een extra agent gekoppeld.',
  ].join('\n')
}

export function separateReport(input: { locale: 'nl' | 'en', name: string, kept: string }) {
  if (input.locale === 'en') {
    return [
      `I added “${input.name}” as its own skill.`,
      'Done:',
      `- “${input.name}” is in the skill list, next to “${input.kept}”.`,
      'Not done:',
      `- “${input.kept}” was not changed.`,
      '- The new skill is not linked to an agent.',
    ].join('\n')
  }
  return [
    `Ik heb “${input.name}” als aparte skill toegevoegd.`,
    'Wel gedaan:',
    `- “${input.name}” staat in de skilllijst, naast “${input.kept}”.`,
    'Niet gedaan:',
    `- “${input.kept}” is niet gewijzigd.`,
    '- De nieuwe skill is niet aan een agent gekoppeld.',
  ].join('\n')
}

export function stoppedReport(input: { locale: 'nl' | 'en', name: string }) {
  if (input.locale === 'en') {
    return [
      'I stopped.',
      'Done:',
      '- Nothing else.',
      'Not done:',
      '- Nothing was added to the skill list.',
      `- “${input.name}” was left as it was.`,
    ].join('\n')
  }
  return [
    'Ik ben gestopt.',
    'Wel gedaan:',
    '- Verder niets.',
    'Niet gedaan:',
    '- Er is niets aan de skilllijst toegevoegd.',
    `- “${input.name}” is ongewijzigd gebleven.`,
  ].join('\n')
}

export function failedReport(locale: 'nl' | 'en', reason: string) {
  if (locale === 'en') {
    return [
      'I could not turn the file into a skill.',
      reason,
      'Done:',
      '- Nothing was saved.',
      'Not done:',
      '- Nothing was added to the skill list.',
      '- No existing skill was changed.',
    ].join('\n')
  }
  return [
    'Ik kon van het bestand geen skill maken.',
    reason,
    'Wel gedaan:',
    '- Er is niets opgeslagen.',
    'Niet gedaan:',
    '- Er is niets aan de skilllijst toegevoegd.',
    '- Geen bestaande skill is gewijzigd.',
  ].join('\n')
}

export function clarifyReport(locale: 'nl' | 'en', name: string) {
  if (locale === 'en') {
    return `I have not changed anything yet. Say whether you want a separate skill, a merge with “${name}”, or to stop.`
  }
  return `Ik heb nog niets gewijzigd. Zeg of je een aparte skill wilt, samenvoegen met “${name}”, of stoppen.`
}
