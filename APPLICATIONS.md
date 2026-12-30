# Applications rollout

The release adds application_domains and mobile_push_devices. Both tables are additive. The first references vm_public_ports with cascading deletion. The second contains encrypted device tokens and expires registrations after 30 days. A mobile client must explicitly enroll.

Provision the gateway from the OpenResty repository before enabling the dashboard. Its loopback service obtains an ACME certificate on the first HTTPS connection after TXT ownership and routing verification. Keep the TXT record. Proxying via an unrelated CDN is unsupported. Certificates remain in the gateway volume on rollback. Upstream applications see the gateway address as their network peer.

For rollback, stop enrollments and push delivery, deploy the preceding API and UI together, and confirm the custom routes leave the gateway inventory. The old release ignores both tables. Keep them intact for recovery. To permanently retire the feature, export the mapping inventory, notify affected users through the normal support process, revoke registrations and retire certificates before a separately reviewed database removal. Never drop VM routes as part of a code rollback.

The signed-in browser test in frontend/tests/application-journey.spec.ts defaults to a local fixture. Its live mode needs an authorized dedicated VM and signed-in state on staging. It removes the temporary public route and retains the deployment on that VM.
