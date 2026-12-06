# Free GitHub Actions worker setup

The worker runs as a short-lived GitHub-hosted runner. It claims queued page jobs from the existing Linkoteq Timesheet Supabase project, writes proposals to the automatic-assistant tables, and exits when the queue is empty. It does not save employee revisions or approve labels.

## Required secrets

1. In `dehghoon/Main-website`, open **Settings → Secrets and variables → Actions** and add repository secret `SUPABASE_SERVICE_ROLE_KEY` with the service-role key from the existing Linkoteq Timesheet Supabase project. Keep the value in GitHub Secrets; do not put it in this repository or a browser setting.
2. In Vercel, add server environment variable `GITHUB_ACTIONS_DISPATCH_TOKEN` to the production deployment. It must be a fine-grained token limited to `dehghoon/Main-website` with **Actions: write**. The upload routes use it only to request a workflow dispatch; the workflow itself receives the Supabase key through GitHub Secrets.

If the dispatch token is absent or the dispatch request fails, the durable Supabase queue remains intact and the hourly scheduled run can recover it. The workflow schedule and upload dispatch become active after this change reaches `main`.

## Enable and inspect

After the workflow is on `main`, open **Actions → Structural Labeling Automatic Assistant** and run it once manually. Confirm that the run can reach Supabase and that a test upload creates proposals in **In Progress**. Review the drawing and save a human revision as usual.

## Cost guardrail

The workflow uses the standard Linux runner and no paid Render worker. On GitHub Free, Actions has a monthly included compute allowance shared with other private-repository workflows. GitHub blocks additional standard-runner usage after the included allowance when no payment method is configured; if a payment method is configured, excess usage may be billed. The hourly recovery run is a fallback; the upload dispatch is the fast path.
