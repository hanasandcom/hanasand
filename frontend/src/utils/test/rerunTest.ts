import { getCookie } from 'hanasand/cookies'
import config from '@/config'

export async function rerunTest(id: string | number) {
    const owner = getCookie('id')
    const token = getCookie('access_token')
    const response = await fetch(`${config.url.api}/test/${id}/rerun`, {
        method: 'POST',
        headers: {
            ...(owner && token ? { id: owner, authorization: 'Bearer ' + token } : {}),
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
    })

    if (!response.ok) {
        throw new Error('Failed to rerun test')
    }

    return await response.json()
}
