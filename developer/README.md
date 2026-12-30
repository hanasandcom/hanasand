# Hanasand delivery kit

Use the Node or Python starter in templates as the root of a GitHub repository. Run
`docker compose up --build` locally and open http://127.0.0.1:3000/ready.
Both examples are stateless and opt in to guarded image recovery. Keep databases
and persistent volumes outside this example service.

## Connect a target

1. Import the repository in Hanasand and deploy it once from /deployments to a private personal VM.
2. Open New deployment, choose the same conversation, VM and environment, then open Saved variables and deployment access.
3. Create a CI token and put it in the secret store of your build environment as HANASAND_DEPLOY_TOKEN.
   Anyone holding it can deploy the current GitHub branch head to this target with its saved variables.
   Use protected branches and environment approvals. Rotate within 30 days. Never commit tokens.
4. Run `python3 python/hanasand.py status` to confirm the target. Configure its probe with
   `python3 python/hanasand.py configure --config hanasand.json` or use Terraform below.
5. Copy deploy.yml to .github/workflows/deploy.yml. Adjust the branch, environment and concurrency group.
   Store the token as a GitHub environment secret. Each push requests the exact branch tip.
   For production, set required reviewers on that environment. CI tokens authorize direct launches
   independently of the dashboard approval queue. Use only one deployment mechanism per target.

For manual builds use `python3 python/hanasand.py deploy --revision FULL_COMMIT_ID`.
A moved branch, duplicate claim, missing checkout or local changes will stop the request.
On timeout check status and deployment history before retrying.
Use `clear` to remove the delivery configuration. Revoke the token in the dashboard.
Neither action stops a running service. Revocation does not cancel an active build.

## SDKs

Copy python/hanasand.py into a Python 3.10+ project. Call Delivery().status(),
.configure(3000, "/ready"), .deploy(revision) or .clear().
Import Delivery from typescript/index.ts in a server-side TypeScript project with fetch support.
Use new Delivery(token), then await status(), configure({port:3000, healthPath:"/ready"}),
deploy(revision) or clear(). Never ship credentials to a browser.

## Terraform

Build the provider with Go 1.23 or newer from the terraform directory.
Run `go build -o "$HOME/.local/hanasand/terraform-provider-hanasand" .`.
Use a dedicated local Terraform CLI configuration with the following development override.
Replace the path with the absolute directory containing the executable.

```hcl
provider_installation {
  dev_overrides {
    "hanasand.com/hanasand/hanasand" = "/absolute/path/to/.local/hanasand"
  }
  direct {}
}
```

Set TF_CLI_CONFIG_FILE to that configuration. From the directory containing example.tf,
edit the target, branch and environment to match status. Run terraform plan and review
before applying. With the local override, skip provider registry initialization.
For an existing configuration use `terraform import hanasand_delivery.app delivery`.
Destroy clears the delivery probe only. This provider manages deployment configuration.
It never creates or deletes a VM.

## Test a proposed patch

Review the suggested diff from the service incident report. Commit the approved
edits and a regression test on a pull request branch. Copy review.yml to
.github/workflows/review.yml on the trusted base branch. Include hanasand.json
and a Compose project at the repository root. An optional test-preview.sh runs
after the HTTP check and should exit nonzero for a failed regression.

The workflow builds the pull request merge revision on a disposable GitHub-hosted
runner without deployment credentials. It records build logs in Actions, checks
the loopback endpoint and removes the Compose stack. A separate job with no checkout
comments on same-repository pull requests. Omit the report job for checks without
comments. Do not use a self-hosted runner or expose production secrets to these jobs.
The temporary test service has no public URL. For a persistent preview use the
dashboard's dedicated staging VM and connect the same-repository pull request.
