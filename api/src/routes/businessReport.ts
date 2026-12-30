import type { FastifyInstance } from 'fastify'
import run from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { HANASAND_ORGANIZATION_ID } from '#utils/auth/organizationPagePolicy.ts'
import { excludedPackage } from '../handlers/billingSpend.ts'
import { portfolio } from '../reports/business.ts'
import { accountsSql, growthSql, lifecycleSql } from '../reports/businessQueries.ts'

export function registerBusinessReport(app: FastifyInstance) {
    app.get('/commercial/business-report', async (req, reply) => {
        reply.header('Cache-Control', 'private, no-store')
        const session = await tokenWrapper(req, reply)
        if (!session.valid) return reply.code(401).send({ error: 'Unauthorized' })
        if (!session.id || session.authenticatedId !== session.id || session.impersonating) {
            return reply.code(403).send({ error: 'Forbidden' })
        }
        const access = await run(`
            SELECT 1 FROM organization_members m JOIN organizations o ON o.id=m.organization_id JOIN users u ON u.id=m.user_id
            WHERE m.user_id=$1 AND o.id=$2 AND o.status='active' AND m.status='active' AND m.role IN ('owner','admin')
              AND u.active AND u.deletion_scheduled_at IS NULL AND u.account_type='user' LIMIT 1
        `, [session.id, HANASAND_ORGANIZATION_ID])
        if (!access.rows.length) return reply.code(403).send({ error: 'Forbidden' })
        const excluded = excludedPackage()
        const test = excluded === 'workspace-package'
        const [accounts, growth, lifecycle] = await Promise.all([
            run(accountsSql, [excluded]), run(growthSql, [excluded]), run(lifecycleSql, [excluded, String(!test)]),
        ])
        return { ...portfolio(accounts.rows), growth: growth.rows, test, lifecycle: lifecycle.rows[0] }
    })
}
