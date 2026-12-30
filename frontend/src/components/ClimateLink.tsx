import Image from 'next/image'

export default function ClimateLink({ compact = false }: { compact?: boolean }) {
    return (
        <a
            href='https://climate.stripe.com/f8BWy9'
            target='_blank'
            rel='noopener noreferrer'
            className='inline-flex min-h-9 w-fit items-center gap-1.5 text-xs leading-5 text-ui-muted underline-offset-4 transition-colors hover:text-ui-text hover:underline focus-visible:underline'
        >
            <Image src='/stripe-climate.svg' width={16} height={16} alt='' unoptimized className='shrink-0' />
            <span>
                {compact ? '1% for carbon removal' : 'We contribute 1% of our revenue to carbon removal through Stripe Climate.'}
                {compact && <span className='sr-only'> through Stripe Climate</span>}
            </span>
        </a>
    )
}
