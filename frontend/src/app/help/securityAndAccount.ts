import type { Entry } from './buildRun'

export const securityAndAccount: Record<string, Entry> = {
    ti: [
        'What can I search for?',
        'Try a company, domain, threat actor or CVE identifier. Use the exact domain to distinguish companies with similar names.',
        'Check a company mention',
        'Search the domain, then try the company name and common aliases.',
        'Compare the original publication date, source and named organization. Treat unverified claims as leads.',
    ],
    sandbox: [
        'When should I use Browser Sandbox?',
        'Use an isolated browser to inspect an unfamiliar public URL. Keep private links, credentials and personal ' +
            'data out of the session.',
        'Review a suspicious link',
        'Open the public URL in Sandbox without signing in.',
        'Compare the initial domain with the final destination and review redirects in the report.',
    ],
    password: [
        'Does Hanasand receive my password?',
        'The check sends only the first five characters of the SHA-1 hash. Your browser compares the returned records locally.',
        'Check a password hash',
        'Generate the SHA-1 hash locally using the instructions on Password check.',
        'Paste the 40-character hash into the checker. If it matches, replace the password everywhere you reused it.',
    ],
    scanner: [
        'Which assets can I scan?',
        'Only scan assets you own or have explicit permission to test. Check the authorized scope before starting.',
        'Review a scanner report',
        'Confirm the report names the intended asset and environment.',
        'Review each finding with the asset owner. Verify the fix on the same authorized asset.',
    ],
    monitoring: [
        'Does HTTP 202 mean an alert was created?',
        'It confirms receipt of the events. Retention rules can drop events and a successful login may trigger no detection.',
        'Verify event ingestion',
        'Use the event guide in Developer API to send a sample event to a test organization.',
        'Save ingestion_id and compare stored_events with dropped_events. Check the timestamp and organization if ' +
            'records are missing.',
    ],
    watchlists: [
        'How do I avoid alerts for similar company names?',
        'Track the exact domain alongside the company name. Review ambiguous matches before adding shorter aliases.',
        'Monitor a supplier',
        'Choose the organization that should receive alerts.',
        'Add the supplier’s domain and trading name to the watchlist. Review the first matches for unrelated companies.',
    ],
    findings: [
        'Does a finding confirm a breach?',
        'No. A finding records a claim or mention. Check the source and the affected domain before escalating.',
        'Triage an exposure finding',
        'Compare the matched term with the company, domain and date in the source.',
        'Record what you verified and what remains uncertain. Open a case if follow-up is needed.',
    ],
    cases: [
        'When should I open a case?',
        'Use a case when a finding needs follow-up, supporting evidence or a handoff to a teammate.',
        'Hand off a case',
        'Record the affected organization, source and timeline.',
        'Separate confirmed facts from open questions and name who will follow up.',
    ],
    delivery: [
        'Why did I get a finding but no notification?',
        'A match and an alert delivery are separate events. Delivery history shows whether a notification was attempted.',
        'Trace a missing alert',
        'Find the match time and organization, then open delivery history.',
        'Check the destination and last result. If there is no attempt, review the watchlist and delivery configuration.',
    ],
    account: [
        'How do I reset my password?',
        'Start on the sign-in page and use the password reset option for the address tied to your account.',
        'Recover account access',
        'Request a reset from the sign-in page and check your spam folder.',
        'Use the latest reset email. If you still cannot sign in, contact support without sharing the link or code.',
    ],
    billing: [
        'Where can I check my monthly cost?',
        'Pricing shows an estimate in NOK. Use your signed-in subscription for your current plan and usage.',
        'Check a price estimate',
        'Select your package and adjust the quantity of each add-on.',
        'Compare the monthly total with your current subscription before making changes.',
    ],
    download: [
        'Should I install Desktop or the CLI?',
        'Choose Desktop for a graphical app or the CLI to work in a terminal.',
        'Download the right installer',
        'Choose macOS, Windows or Linux and check the architecture of your machine.',
        'Select Desktop or CLI. Compare the downloaded file’s SHA-256 checksum with the one listed for that version.',
    ],
    trust: [
        'Where do I report a security concern?',
        'Use the Trust center to contact support. Follow the email encryption instructions for sensitive details.',
        'Report a security concern',
        'Note the affected page, time and what you observed. Remove tokens and personal data.',
        'Check the email encryption guide before sending sensitive details.',
    ],
}
