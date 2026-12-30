import Link from 'next/link'
export default function ReplicaGuide() {
    return <details className='border-t border-ui-border pt-2'>
        <summary className='cursor-pointer py-2 font-semibold text-ui-primary'>Run balanced application replicas</summary>
        <p>Use an existing Linux VM or provision the Docker template with at least 4 vCPU and 4 GiB memory.
            This runs 2–6 stateless workers on one VM. Nginx discovers them through Docker DNS and sends
            requests to the least busy worker. A host outage takes the whole group offline.</p>
        <ol className='my-3 grid list-decimal gap-2 pl-5'>
            <li><Link prefetch={false} href='/templates/hanasand-replicas.sh' download className='text-ui-primary underline'>
                Download the Compose setup script</Link>. Inspect it, then transfer it to the VM.
                Use a regular account with Docker access, Compose v2.20+, Bash, flock and a systemd user session.</li>
            <li>Extract into a new directory and review the files. Starting pulls the sample image and creates containers.
                The gateway listens on loopback only.
            <pre className='my-2 overflow-x-auto rounded bg-ui-raised p-2'>{`bash hanasand-replicas.sh
cd ~/.local/share/hanasand-replicas
cat compose.yaml gateway.conf app.conf manage
./manage start
for i in 1 2 3 4; do curl -fsS http://127.0.0.1:8080/; done`}</pre>
            </li>
            <li>Check for different worker names. Use <code>./manage scale 3</code> for manual scaling.
                For your own app, replace the sample image and remove its app.conf mount before first start.
                Serve HTTP on 8080 with a /health endpoint and adjust the health check for your image.
                Keep the half-core and 256 MiB limits per worker.</li>
            <li>Optional · run <code>./manage enable</code> to check CPU every minute. Two high readings at 70% or more
                add one worker. Five low readings at 20% or less remove one. Changes pause for five minutes.
                Only enable for interchangeable workers that can tolerate interruption.
                The timer needs a running user session.</li>
            <li>Run <code>./manage disable</code> to stop automation. Inspect with <code>docker compose ps</code>.
                Run <code>docker compose down</code> in the project directory to remove the group.</li>
        </ol>
    </details>
}
