export type DecorationCatalogItem = { slug: string; label: string; description?: string }

export const decorationCatalog: DecorationCatalogItem[] = [
    { slug: 'flower-bed', label: 'Flower Bed', description: 'A planted flower bed.' },
    { slug: 'hero-statue', label: 'Hero Statue', description: 'A monument to a village hero.' },
    { slug: 'small-tree', label: 'Small Tree', description: 'A small ornamental tree.' },
    { slug: 'stone-statue', label: 'Stone Statue', description: 'A small stone monument.' },
]
