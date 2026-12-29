// The intake route lives outside the versioned intelligence API.
export const eventExample = [
    'curl -i https://api.hanasand.com/mill \\',
    '  -H "X-API-Key: $HANASAND_API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    '  --data \'{"timestamp":"\'"$(date -u +%Y-%m-%dT%H:%M:%SZ)"\'","event_type":"authentication","action":"login","outcome":"success","user":{"id":"sample-user"},"source":{"ip":"203.0.113.10","country":"NO"}}\'',
].join('\n')
