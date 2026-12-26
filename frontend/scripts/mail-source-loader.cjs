// The shared ESM package names emitted .js files. Resolve its imports against
// the original .ts and .tsx sources without changing the published package.
module.exports = function mailSourceLoader(source) {
    return source.replace(/(\bfrom\s+['"]\.{1,2}\/[^'"\n]+)\.js(['"])/g, '$1$2')
}
