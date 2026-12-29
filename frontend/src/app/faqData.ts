export const faqs = [
    {
        category: 'Basics',
        question: 'What is a threat actor?',
        answer: 'A threat actor is a person, group, or organization that carries out cyber activity. In Hanasand, the term usually means a ransomware group, leak-site operator, broker, or criminal crew claiming access to data.',
    },
    {
        category: 'Monitoring',
        question: 'What does Hanasand monitor?',
        answer: 'Hanasand monitors company, vendor, domain, brand, and executive mentions across exposure sources such as leak sites, extortion posts, public threat intelligence, advisories, and analyst-reviewed records.',
    },
    {
        category: 'Alerts',
        question: 'What counts as a company exposure alert?',
        answer: 'An exposure alert is created when a monitored company, supplier, domain, or related term appears in a source that may indicate leaked data, ransomware activity, credential exposure, or a security-relevant claim.',
    },
    {
        category: 'Alerts',
        question: 'Does an alert mean the company was breached?',
        answer: 'No. An alert means a source made a relevant claim or mention. Hanasand shows the source, context, data mentioned, confidence, and next review step so an analyst can verify the claim before escalation.',
    },
    {
        category: 'Monitoring',
        question: 'How often is activity refreshed?',
        answer: 'The live activity feed refreshes automatically. Some sources update within minutes, while others depend on source availability, verification, and collection timing.',
    },
    {
        category: 'Monitoring',
        question: 'Can Hanasand monitor vendors and suppliers?',
        answer: 'Yes. Watchlists can include suppliers, portfolio companies, subsidiaries, domains, brands, and executive names so third-party exposure is visible before it becomes a customer issue.',
    },
    {
        category: 'Alerts',
        question: 'What information is included in an alert?',
        answer: 'A typical alert includes the actor or source, company name, data mentioned, country if available, timing, source context, confidence, and suggested triage action.',
    },
    {
        category: 'Basics',
        question: 'What is dark web monitoring?',
        answer: 'Dark web monitoring is the process of watching hard-to-find or restricted sources for mentions of companies, credentials, data sets, actors, and other risk signals.',
    },
    {
        category: 'Basics',
        question: 'What is ransomware monitoring?',
        answer: 'Ransomware monitoring tracks groups and leak sites where attackers publish claims about victims, stolen data, negotiations, or planned disclosures.',
    },
    {
        category: 'Basics',
        question: 'What is a leak site?',
        answer: 'A leak site is a page or service where an actor publishes victim names, samples, files, or claims intended to pressure organizations or advertise stolen data.',
    },
    {
        category: 'Alerts',
        question: 'What does "not disclosed by TA" mean?',
        answer: 'It means the threat actor did not disclose that specific detail in the source material. Hanasand preserves that uncertainty instead of inventing missing facts.',
    },
    {
        category: 'Routing',
        question: 'Can alerts be sent to our existing tools?',
        answer: 'Yes. Alerts can be routed through webhooks and operational workflows so teams can send findings into Slack, Jira, SIEM, case queues, or internal review systems.',
    },
    {
        category: 'Monitoring',
        question: 'Can we search historical exposure records?',
        answer: 'Yes. The threat intelligence search lets teams look up companies, domains, vendors, groups, source notes, and past exposure records.',
    },
    {
        category: 'Alerts',
        question: 'How should a team triage a new mention?',
        answer: 'Start by checking whether the source names the correct organization, whether the mentioned records match the business, how fresh the post is, and whether the actor has a history of credible claims.',
    },
    {
        category: 'Trust',
        question: 'Does Hanasand replace incident response?',
        answer: 'No. Hanasand provides monitoring, context, and routing. Incident response, legal review, forensics, and customer communication remain the responsibility of the organization and its response partners.',
    },
    {
        category: 'Trust',
        question: 'Who is Hanasand for?',
        answer: 'Hanasand is for security teams, founders, managed service providers, portfolio operators, and risk teams that need early visibility into external exposure claims.',
    },
] as const

export const homepageFaqs = [
    { category: 'Build', question: 'Where can I start a project?', answer: 'Open Workspace from Explore all tools to start a shared project. Use Repositories to work with existing code.' },
    { category: 'Run', question: 'How do I investigate a slow service?', answer: 'Start with Service checks. If you have system access, compare the response time with Log search and review the affected container.' },
    { category: 'Secure', question: 'Which tools can I try before signing in?', answer: 'Try Threat Search, Browser Sandbox or Password check. Filter Explore all tools by Public to see more options.' },
    ...faqs.slice(0, 7),
]

export const faqCategories = ['Basics', 'Monitoring', 'Alerts', 'Routing', 'Trust'] as const
