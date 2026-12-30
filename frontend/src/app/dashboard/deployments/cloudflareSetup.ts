// The token stays on the customer's computer. Only public DNS records are embedded.
export function cloudflareSetup(host: string, proof: string, target: string) {
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(host) ||
        !/^hanasand-verification=[a-f0-9]{48}$/.test(proof) ||
        !/^[a-z0-9-]+\.hanasand\.com$/.test(target)) throw Error('Refresh the DNS instructions.')
    return `#!/usr/bin/env python3
"""Add missing DNS records only. Use a Cloudflare API token scoped to this zone with DNS read and edit access."""
import getpass
import json
import re
import urllib.parse
import urllib.request
import urllib.error

HOST = "${host}"
PROOF = "${proof}"
TARGET = "${target}"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def changes(existing):
    pending = []
    for kind, name, content in [('TXT', '_hanasand.' + HOST, PROOF), ('CNAME', HOST, TARGET)]:
        entries = existing[name]
        found = False
        for record in entries:
            value = record['content'].strip('"').rstrip('.')
            if record['type'] == kind and value == content and not record.get('proxied'):
                found = True
            elif kind == 'CNAME' or record['type'] in ('TXT', 'CNAME'):
                raise SystemExit('Conflicting record at ' + name + '. No changes sent.')
        if not found:
            item = dict(type=kind, name=name, content=content, ttl=1)
            if kind == 'CNAME':
                item['proxied'] = False
            pending.append(item)
    return pending

def main():
    zone = input('Cloudflare Zone ID for ' + HOST + ' (32 hex characters): ').strip()
    if not re.fullmatch('[a-fA-F0-9]{32}', zone):
        raise SystemExit('Invalid zone ID.')
    token = getpass.getpass('Zone-scoped Cloudflare API token: ').strip()
    if not token or not token.isalnum() and not re.fullmatch('[a-zA-Z0-9_-]+', token):
        raise SystemExit('Invalid token format.')
    base = 'https://api.cloudflare.com/client/v4/zones/' + zone + '/dns_records'
    opener = urllib.request.build_opener(NoRedirect())
    def api(suffix, data=None):
        body = None if data is None else json.dumps(data).encode()
        req = urllib.request.Request(base + suffix, data=body, headers={
            'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
        try:
            with opener.open(req, timeout=20) as response:
                result = json.load(response)
        except (urllib.error.URLError, ValueError, TimeoutError):
            raise SystemExit('Cloudflare request failed. Check DNS records before retrying.') from None
        if not result.get('success') or result.get('result_info', {}).get('total_pages', 1) > 1:
            raise SystemExit('Could not confirm all records. Check the zone manually.')
        return result['result']
    records = {name: api('?' + urllib.parse.urlencode({'name':name, 'per_page':100}))
               for name in [HOST, '_hanasand.' + HOST]}
    pending = changes(records)
    if not pending:
        print('Already configured. Return to Applications and verify DNS.')
        return
    print(json.dumps(pending, indent=2))
    if input('Type ' + HOST + ' to create these public records: ').strip() != HOST:
        raise SystemExit('Cancelled.')
    api('/batch', {'posts':pending})
    print('Records submitted. Return to Applications and verify DNS after propagation.')

if __name__ == '__main__':
    main()
`
}
