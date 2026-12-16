import { fetchVerifiedAccountContext } from './fetchVerifiedAccountContext'
import { fetchCoreMemoryContext } from './coreMemoryTools'

export function fetchPromptUserContext(hasCurrentSession: boolean, prompt: string) {
    return hasCurrentSession
        ? Promise.all([fetchVerifiedAccountContext(), fetchCoreMemoryContext(prompt)])
        : Promise.resolve([null, []] as const)
}
