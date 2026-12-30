import { expect, mock, test } from 'bun:test'
const name = 'preview-12345678901234567890'
const query = mock(async (_sql:string, params:string[])=>({rows:params[0]===name && params[1]==='owner'?[1]:[]}))
mock.module('#db',()=>({default:query}))
const { verifyOwnedPreview } = await import('../../src/handlers/vms/preview.ts')

test('preview cleanup demands an unshared VM and its original creation event', async()=>{
    await expect(verifyOwnedPreview('prod','owner')).rejects.toMatchObject({statusCode:403})
    expect(query).not.toHaveBeenCalled()
    await expect(verifyOwnedPreview(name,'other')).rejects.toMatchObject({statusCode:403})
    await verifyOwnedPreview(name,'owner')
    const sql = query.mock.calls[0][0]
    for (const clause of ['v.owner=$2','v.created_by=$2','organization_id IS NULL','v.access_users','vm.created','deployment-preview','e.created_at >= v.created_at'])
        expect(sql).toContain(clause)
})
