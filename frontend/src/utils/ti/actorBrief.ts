import type { TiSearchResponse } from './search'

const apt29 = {
    summary: 'The US and UK attribute APT29 to Russia’s Foreign Intelligence Service (SVR). Active since at least 2008, the group has targeted government networks, research institutes and think tanks. Its operations include the SolarWinds compromise and attempts to obtain COVID-19 vaccine research.',
    aliases: ['Cozy Bear', 'Midnight Blizzard', 'NOBELIUM', 'The Dukes'],
    objective: 'Espionage',
    origin: 'Russia',
    targets: ['Canada', 'United Kingdom', 'United States'],
    sectors: ['Government', 'Medical research', 'Think tanks'],
    tools: ['WellMess', 'WellMail', 'SUNBURST'],
    techniques: ['T1110.003 · Password spraying', 'T1078 · Valid accounts'],
    reference: 'https://attack.mitre.org/groups/G0016/',
    targeting: 'https://www.cyber.gc.ca/en/guidance/cyber-threat-bulletin-continued-impact-covid-19-cyber-threat-activity',
}

export function actorBrief(result: TiSearchResponse) {
    if (result.actorIdentity?.ambiguous) return
    const candidates = result.actorIdentity?.candidates ?? []
    if (candidates.length > 1) return
    const id = candidates[0]?.externalId
    if (id ? id === 'G0016' : /^apt[ -]?29$/i.test(result.query.trim())) return apt29
}
