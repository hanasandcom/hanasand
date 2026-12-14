/* eslint-disable @typescript-eslint/no-require-imports -- Next.js loads this config as CommonJS. */
const appRoutes = require('./src/utils/routes/appRoutes.json')
const path = require('node:path')
const monorepoRoot = path.resolve(__dirname, '..')

const nextConfig = {
    typescript: { tsconfigPath: 'tsconfig.typecheck.json' },
    distDir: process.env.NEXT_DIST_DIR || '.next',
    ...(process.env.NODE_ENV === 'development' ? { outputFileTracingRoot: monorepoRoot } : {}),
    deploymentId: process.env.NEXT_PUBLIC_HANASAND_RELEASE_COMMIT || process.env.NEXT_DEPLOYMENT_ID,
    allowedDevOrigins: ['127.0.0.1'],
    experimental: {
        cpus: 2,
    },
    output: 'standalone',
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
                destination: 'https://ti.hanasand.com/dashboard/ti/enrichment',
                permanent: true,
            },
            {
                source: '/ti/profiles',
                destination: 'https://ti.hanasand.com/dashboard/ti/enrichment',
                permanent: true,
            },
            {
                source: '/ti/domains/:path*',
                destination: 'https://ti.hanasand.com/dashboard/ti/sources',
                permanent: true,
            },
            {
                source: '/dashboard/ti/domains/:path*',
                destination: 'https://ti.hanasand.com/dashboard/ti/sources',
                permanent: true,
            },
            {
                source: '/ti/:path*',
                destination: 'https://ti.hanasand.com/ti/:path*',
                permanent: true,
            },
            {
                source: '/dashboard/ti/:path*',
                destination: 'https://ti.hanasand.com/dashboard/ti/:path*',
                permanent: true,
            },
            {
                source: '/api/openapi/ti',
                destination: 'https://ti.hanasand.com/api/openapi/ti',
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
    turbopack: {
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
