import { createServer } from 'node:http'
createServer((req, res) => {
    res.statusCode = ['/', '/ready'].includes(req.url) ? 200 : 404
    res.end('Ready\n')
}).listen(3000,'0.0.0.0')
