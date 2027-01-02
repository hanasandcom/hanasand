/* eslint-disable @typescript-eslint/no-require-imports -- Next.js loads this config as CommonJS. */
const appRoutes = require('./src/utils/routes/appRoutes.json')
const path = require('node:path')
const monorepoRoot = path.resolve(__dirname, '..')

const nextConfig = {
    typescript: {
        tsconfigPath: 'tsconfig.typecheck.json',
        // Only set by builds gated on typecheck:build. Direct Next builds still check types.
        ignoreBuildErrors: process.env.HANASAND_EXTERNAL_TYPECHECK === '1',
    },
    distDir: process.env.NEXT_DIST_DIR || '.next',
    ...(process.env.NODE_ENV === 'development' ? { outputFileTracingRoot: monorepoRoot } : {}),
    deploymentId: process.env.NEXT_PUBLIC_HANASAND_RELEASE_COMMIT || process.env.NEXT_DEPLOYMENT_ID,
    allowedDevOrigins: ['127.0.0.1'],
    experimental: {
        ...(process.env.HANASAND_RUNTIME_DEPLOYMENT === '1' ? { runtimeServerDeploymentId: true } : {}),
        cpus: 4,
        staticGenerationMaxConcurrency: 16,
        turbopackFileSystemCacheForBuild: true,
    },
    output: 'standalone',
    // The CLI store reads uploaded files from /var/lib/hanasand-cli. Its dynamic
    // filesystem calls otherwise trace the entire source and test trees.
    outputFileTracingExcludes: Object.fromEntries(
        ['/api/public/cli/**', '/api/admin/cli-release', '/download'].map(route =>
            [route, ['./src/**/*', './tests/**/*', './scripts/**/*']],
        ),
    ),
    async headers() {
        return [
            {
                source: '/buildings/thumbnails/:path*',
                headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
            },
            {
                source: '/security.txt',
                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'public, max-age=31449600',
                    },
                ],
            },
            {
                source: '/.well-known/security.txt',
                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'public, max-age=31449600',
                    },
                ],
            },
            {
                source: '/:path*',
                headers: [
                    {
                        key: 'X-Content-Type-Options',
                        value: 'nosniff',
                    },
                    {
                        key: 'X-Frame-Options',
                        value: 'SAMEORIGIN',
                    },
                    {
                        key: 'Referrer-Policy',
                        value: 'strict-origin-when-cross-origin',
                    },
                    {
                        key: 'Permissions-Policy',
                        value: 'camera=(), geolocation=(), microphone=()',
                    },
                ],
            },
        ]
    },
    // The canonical Findings route maps to the dashboard/findings page folder via appRoutes.json.
    async rewrites() {
        return {
            beforeFiles: [
                { source: '/cli-releases/:asset*', destination: '/api/public/cli/cli-releases/:asset*' },
                ...['install.sh', 'install.ps1', 'hanasand-cli.tar.gz'].map(name => ({
                    source: '/' + name, destination: '/api/public/cli/' + name,
                })),
                { source: '/api/dwm', destination: '/api/findings' },
                { source: '/api/dwm/:path*', destination: '/api/findings/:path*' },
                ...appRoutes
                    .filter(([, canonical]) => canonical !== '/dashboard')
                    .sort((a, b) => b[1].length - a[1].length)
                    .map(([legacy, canonical]) => ({
                        source: `${canonical}/:path*`,
                        destination: `${legacy}/:path*`,
                    })),
            ],
        }
    },
    async redirects() {
        return [
            { source: '/prompt', destination: '/ai', permanent: false },
            { source: '/.well-known/security.txt', destination: '/security.txt', permanent: true },
            { source: '/.well-known', destination: '/security.txt', permanent: true },
            { source: '/findings/watchlists', destination: '/watchlists', permanent: true },
            {
                source: '/ti/enrichment',
                destination: '/dashboard/ti/enrichment',
                permanent: true,
            },
            {
                source: '/ti/profiles',
                destination: '/dashboard/ti/enrichment',
                permanent: true,
            },
            {
                source: '/ti/domains/:path*',
                destination: '/dashboard/ti/sources',
                permanent: true,
            },
            {
                source: '/dashboard/ti/domains/:path*',
                destination: '/dashboard/ti/sources',
                permanent: true,
            },
            { source: '/cases/MON-:number', destination: '/cases/HA-:number', permanent: true },
            {
                source: '/dashboard/cases/MON-:number',
                destination: '/cases/HA-:number',
                permanent: true,
            },
            { source: '/dwm/cases/:path*', destination: '/cases/:path*', permanent: true },
            { source: '/dwm', destination: '/findings', permanent: true },
            { source: '/dwm/:path*', destination: '/findings/:path*', permanent: true },
            {
                source: '/dashboard/dwm/cases/:path*',
                destination: '/cases/:path*',
                permanent: true,
            },
            { source: '/dashboard/dwm', destination: '/findings', permanent: true },
            { source: '/dashboard/dwm/:path*', destination: '/findings/:path*', permanent: true },
            {
                source: '/solutions/dwm',
                destination: '/findings',
                permanent: true,
            },
            {
                source: '/solutions/onion-session',
                destination: '/browser',
                permanent: true,
            },
        ]
    },
    webpack(config) {
        // Shared Mail uses ESM output extensions in its TypeScript sources.
        config.module.rules.push({
            include: path.resolve(__dirname, 'packages/hanasand/src/mail'),
            resolve: { extensionAlias: { '.js': ['.js', '.ts', '.tsx'] } },
        })
        return config
    },
    turbopack: {
        rules: process.env.HANASAND_MAIL_PREPARED === '1' ? {} : {
            '**/packages/hanasand/src/mail/**/*.ts*': {
                loaders: [path.resolve(__dirname, 'scripts/mail-source-loader.cjs')],
            },
        },
        root: monorepoRoot,
    },
    images: {
        qualities: [75, 100],
        localPatterns: [
            { pathname: '/**', search: '' },
            { pathname: '/hanasand-logo.png', search: '?v=transparent-1' },
        ],
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'cdn.hanasand.com',
                port: '',
                pathname: '/**',
                search: '',
            },
            {
                protocol: 'http',
                hostname: 'localhost',
                port: '8501',
                pathname: '/**',
                search: '',
            },
        ],
    },
}

module.exports = nextConfig
