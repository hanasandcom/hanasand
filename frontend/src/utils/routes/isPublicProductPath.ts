export default function isPublicProductPath(path: string | null | undefined) {
    if (!path) {
        return false
    }

    let pathname: string

    try {
        pathname = new URL(path).pathname
    } catch {
        pathname = path.split('?')[0]?.split('#')[0] || path
    }

    return pathname === '/'
        || pathname === '/pricing'
        || pathname === '/tools'
        || pathname === '/trust'
        || pathname === '/help'
        || pathname === '/demo'
        || pathname === '/getting-started'
        || pathname === '/intelligence'
        || pathname.startsWith('/tools/')
        || pathname === '/findings'
        || pathname.startsWith('/solutions/')
        || pathname === '/contact'
        || pathname === '/developers'
        || pathname === '/about'
        || pathname === '/thesis'
        || pathname === '/activity'
        || pathname === '/ti'
        || pathname.startsWith('/ti/')
        || pathname === '/pwned'
        || pathname === '/status'
        || pathname === '/gallery'
        || pathname === '/upload'
        || pathname === '/login'
        || pathname === '/register'
        || pathname === '/reset-password'
        || pathname === '/secure-account'
        || pathname === '/reset-password-again'
        || pathname === '/account-pending-deletion'
        || pathname === '/reserved-usernames'
        || pathname === '/terms'
        || pathname === '/privacy'
        || pathname === '/cookies'
        || pathname === '/cookie-settings'
        || pathname === '/g'
        || pathname.startsWith('/g/')
        || pathname === '/article'
        || pathname.startsWith('/article/')
        || pathname === '/articles'
        || pathname.startsWith('/articles/')
        || pathname === '/test'
        || pathname.startsWith('/test/')
}
