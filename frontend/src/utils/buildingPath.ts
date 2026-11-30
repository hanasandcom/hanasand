import { studioSlug } from './studio'

export const buildingPath = (name: string) => `/studio/buildings/${studioSlug(name)}`
