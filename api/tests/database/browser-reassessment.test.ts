import { expect, test } from 'bun:test'
import pg from 'pg'
import { downloadIndex, reassessDownloads } from '../../src/utils/browserReassessment.ts'
import { recordMonitoringOutcome } from '../../src/utils/monitoringIssues.ts'
import type { AutomationRow } from '../../src/utils/automationTypes.ts'
import type { queryOnce } from '../../src/utils/db.ts'

const socket = process.env.SANDBOX_REVIEW_TEST_SOCKET
test.skipIf(!socket)('late reputation verdicts produce one scoped case and each run counts once', async () => {
    if (!socket?.startsWith('/private/tmp/ha-reassess.')) throw Error('Use an isolated database socket')
    const client = new pg.Client({ host: socket, database: 'postgres' })
    await client.connect()
    const query = client.query.bind(client) as typeof queryOnce
    const automation = { id: 'a', owner_id: 'owner', organization_id: 'org', monitoring_type: 'browser',
        action_type: 'agent_prompt', target_url: 'https://example.org/' } as AutomationRow
    const target = automation.target_url!
    const hash = 'a'.repeat(64)
    const check = () => reassessDownloads(query, automation, target, [])
    try {
        await client.query(`BEGIN;
            CREATE TEMP TABLE agent_automation_runs(id text PRIMARY KEY, automation_id text, owner_id text, status text,
                artifacts jsonb, started_at timestamptz DEFAULT now(), issue_id bigint);
            CREATE TEMP TABLE mail_reputation_cache(resource_type text,resource_hash char(64),status text,
                flagged int,total int,checked_at timestamptz,expires_at timestamptz);
            CREATE TEMP TABLE monitoring_issue_checks(issue_id bigint,automation_id text,active boolean,PRIMARY KEY(issue_id,automation_id));
            CREATE TEMP TABLE monitoring_issues(id bigint generated always as identity PRIMARY KEY, automation_id text,
                summary text,kind text, status_override text,severity_override text,merged_into bigint,resolved_at timestamptz,
                correlation_key text UNIQUE,fingerprint text,last_seen_at timestamptz DEFAULT NOW(),disk_diagnostics jsonb,
                occurrences int DEFAULT 1,history jsonb DEFAULT '[]',resolution jsonb,comments jsonb DEFAULT '[]');
            INSERT INTO agent_automation_runs(id,automation_id,owner_id,status,artifacts) VALUES
            ('1','a','owner','completed','[]'),('2','a','owner','completed','[]')`)
        await query('INSERT INTO agent_automation_runs VALUES (\'old\',\'a\',\'owner\',\'completed\',$1,now()-interval \'1 day\')',
            [JSON.stringify([downloadIndex(automation, target, [hash])])])
        expect((await check()).changes).toEqual([])
        await query('INSERT INTO mail_reputation_cache VALUES (\'file\',$1,\'known\',1,90,NOW(),NOW()+interval \'1 hour\')', [hash])
        expect((await check()).changes).toEqual([])
        await query('UPDATE mail_reputation_cache SET flagged=3')
        const review = await check()
        expect(review.artifacts[0].text).toContain(hash + ' · VirusTotal 3/90')
        expect((await reassessDownloads(query, { ...automation, organization_id: 'other' }, target, [])).changes).toEqual([])
        expect((await reassessDownloads(query, { ...automation, owner_id: 'other' }, target, [])).changes).toEqual([])
        expect((await reassessDownloads(query, automation, 'https://other.org/', [])).changes).toEqual([])
        const message = 'example.org · ' + review.changes[0] + ' · VirusTotal 0/90 · urlquery 0'
        const record = (id: string) => recordMonitoringOutcome(automation, id, 'warning', message, query)
        const issue = await record('1')
        expect(issue).toBeTruthy()
        expect(await record('1')).toBe(issue)
        expect(await record('2')).toBe(issue)
        expect((await query('SELECT occurrences FROM monitoring_issues')).rows).toEqual([{ occurrences: 2 }])
        await query('UPDATE mail_reputation_cache SET expires_at=now()')
        expect((await check()).changes).toEqual([])
    } finally {
        await client.query('ROLLBACK')
        await client.end()
    }
})
