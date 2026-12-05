# Self-hosted GitHub Actions Runner — Operations

Status: operational since 2026-12-05 on the OchCloud VPS (57.130.80.158,
`ubuntu@`, key `~/.ssh/work` on the operator workstation). Runner:
`terrafield-ochcloud-1`, repo-scoped to BROCKUGANDA/Terrafield-Atlas,
labels `[self-hosted, linux, x64, terrafield-vps]`. Production web runs on a
separate host (135.181.83.101, `hetzner-hermes`); deploys build on this
runner and transfer the image + source there over SSH (key:
`/mnt/terrafield/.ssh-deploy/id_ed25519`, pubkey authorized for root on the
production host). An initial runner on the production host itself
(terrafield-vps-1) was deregistered the same day; do not run two runners
with the same labels.
All workflows (ci, deploy, promote, release-please, codspeed) target it.

## Why

The GitHub account is billing-locked: hosted jobs never start ("account is
locked due to a billing issue", annotations on every run from 2026-11-26).
Self-hosted jobs are not billed per minute and run despite the lock
(verified: promote run 47525142766 succeeded 2026-12-05).

## Install / reinstall (idempotent)

```bash
TOKEN=$(gh api -X POST repos/BROCKUGANDA/Terrafield-Atlas/actions/runners/registration-token --jq .token)
# on the VPS, from a repo checkout, as root:
RUNNER_TOKEN=$TOKEN sh deploy/scripts/install-github-runner.sh
```

Creates user `ghrunner` (docker group; home on the TerraField block
volume), installs the runner under `/mnt/terrafield/actions-runner`
(sdc, 1T block storage — the 100G root disk is full), writes
`/etc/systemd/system/github-runner.service`
from `deploy/systemd/github-runner.service`, enables it at boot, and chowns
`/opt/terrafield-atlas` to `ghrunner` (deploy job syncs/builds there).
Tightens `/opt/terrafield-atlas/.env` to mode 600.

## Verify / operate

```bash
gh api repos/BROCKUGANDA/Terrafield-Atlas/actions/runners   # status: online
ssh -i ~/.ssh/work ubuntu@57.130.80.158 'systemctl status github-runner; journalctl -u github-runner -n 50'
gh run list --workflow ci.yml --limit 5
```

Update: re-run the installer (configures with `--replace`, keeps `_work`).
Remove: `config.sh remove --token <remove-token>` (gh api .../runners/<id>/remove-token),
then `systemctl disable --now github-runner`, delete user + /mnt/terrafield/actions-runner.

## Security model and residual risk

- Repo-scoped runner: only this repository's workflows can target it.
- The runner user is in the `docker` group (required for image builds and
  service containers), which is effectively root-equivalent on the host.
  Workflow code therefore executes with host-level privilege. This is
  acceptable only because the repository is private and triggers are
  owner-controlled (pushes to own branches, workflow_dispatch, PRs from
  same-repo branches). Never enable this runner for fork PRs or untrusted
  contributors; if the repo ever accepts external PRs, move PR jobs back to
  hosted runners or a separate ephemeral runner host.
- Registration tokens expire in ~1 hour and are single-registration; the
  installer never persists the token.
- Production resources: CI/deploy builds share 4 cores / 7 GiB with live
  containers. One runner = one job at a time (serial queue). Watch
  `docker ps` health after deploy runs; release-vps.sh gates on readiness
  and rolls back to the pre-release backup + image on failure.

## Known limits

- Single runner is a single point of failure for CI/deploy (not for the
  running production stack, which is unaffected if the runner stops).
- `prisma migrate deploy` in CI uses published service ports
  (55434/56380 on the host) because bare-metal self-hosted steps cannot
  resolve service-container hostnames. Keep those ports free on the host.
- CodSpeed in simulation mode runs here; benchmark comparability vs hosted
  CPUs is not guaranteed — treat trends, not absolutes.
