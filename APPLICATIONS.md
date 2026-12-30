# Applications rollout

The release adds application_domains and mobile_push_devices. Both tables are additive. The first references vm_public_ports with cascading deletion. The second contains encrypted device tokens and expires registrations after 30 days. A mobile client must explicitly enroll.

Provision the gateway from the OpenResty repository before enabling the dashboard. Its loopback service obtains an ACME certificate on the first HTTPS connection after TXT ownership and routing verification. Keep the TXT record. Proxying via an unrelated CDN is unsupported. Certificates remain in the gateway volume on rollback. Upstream applications see the gateway address as their network peer.

For rollback, stop enrollments and push delivery, deploy the preceding API and UI together, and confirm the custom routes leave the gateway inventory. The old release ignores both tables. Keep them intact for recovery. To permanently retire the feature, export the mapping inventory, notify affected users through the normal support process, revoke registrations and retire certificates before a separately reviewed database removal. Never drop VM routes as part of a code rollback.

The signed-in browser test in frontend/tests/application-journey.spec.ts defaults to a local fixture. Its live mode needs an authorized dedicated VM and signed-in state on staging. It removes the temporary public route and retains the deployment on that VM.

## Managed stacks and private databases

Open Applications and choose a current private launch on an unshared personal VM with Docker Compose and failover off. The managed stack reuses the launch image without its volumes or runtime credentials. The original deployment remains separate. A later Git launch does not replace the managed copy.

1. Under Databases, choose PostgreSQL or Redis, check status and confirm creation if separate storage is needed. Link the engine under Containers instead of also selecting the corresponding bundled database. The app reads DATABASE_URL or REDIS_URL over the internal Docker network. Docker administrators can read container environment variables.
2. Under Containers, choose a separate VM port, the image's listening port and health path. The same image must support HANASAND_ROLE=worker before adding workers. Review per-container CPU and memory and ensure the VM can accommodate all replicas. The optional /data volume is shared, so the app must coordinate concurrent writes. Use secret files for sensitive APP_ settings. The application reads the path in APP_NAME_FILE for a secret called APP_NAME.
3. Keep loopback binding unless external access is intended. A public binding opens the VM interface before any domain is created. Restrict direct traffic at the firewall and enforce authentication in the app. Confirm the runtime plan. After the stack passes its checks, publish the reviewed hostname, verify HTTPS and follow the custom domain instructions if needed. Worker and database ports remain private.
4. Stop the stack before reconfiguring it. Remove public VM routes and their custom mappings before retiring the gateway or reusing its port. Stopping containers does not remove a route. Replicas and linked databases run on a single host.

Database backups briefly stop the selected engine. Keep an independent off-host backup. Restore replaces the database with the selected local copy. Pause writers first, take a fresh backup and verify the result before resuming. Creating a backup retains the three newest copies, so check that the intended restore point is still present. A database restore does not rewind application files.

For code rollback, disable sampling as described in [telemetry operations](api/src/utils/telemetry/README.md), restore the preceding frontend and API, and retain the guest projects and database directories. Older control panels cannot manage the new settings. Do not apply an older Compose configuration over an upgraded project. Inventory existing public routes and keep them pointed at their original gateways. Reinstall compatible controls before making further changes.
