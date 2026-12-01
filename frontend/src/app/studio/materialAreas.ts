type Part = { material: string, vertices: number[][], indices: number[] }

// Sum the area of each modeled triangle, including surfaces inside the model.
export function materialAreas(parts: Part[]): Record<string, number> {
    const areas: Record<string, number> = {}
    for (const part of parts) {
        let area = 0
        for (let i = 0; i + 2 < part.indices.length; i += 3) {
            const [a, b, c] = part.indices.slice(i, i + 3).map(index => part.vertices[index])
            if (!a || !b || !c) continue
            const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
            const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
            area += Math.hypot(ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]) / 2
        }
        areas[part.material] = (areas[part.material] ?? 0) + area
    }
    return areas
}
