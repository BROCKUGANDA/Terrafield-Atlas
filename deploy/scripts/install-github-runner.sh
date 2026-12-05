#!/bin/sh
# Install a repo-scoped GitHub Actions self-hosted runner on this VPS.
# Run as root ON the VPS:
#   TOKEN=$(gh api -X POST repos/BROCKUGANDA/Terrafield-Atlas/actions/runners/registration-token --jq .token)
#   RUNNER_TOKEN=$TOKEN sh install-github-runner.sh
# Idempotent: reconfigures with --replace and reinstalls the systemd unit.
set -eu

REPO_URL=${REPO_URL:-https://github.com/BROCKUGANDA/Terrafield-Atlas}
RUNNER_NAME=${RUNNER_NAME:-terrafield-vps-1}
RUNNER_LABELS=${RUNNER_LABELS:-terrafield-vps,linux,x64}
RUNNER_USER=${RUNNER_USER:-ghrunner}
INSTALL_DIR=${INSTALL_DIR:-/opt/actions-runner}
APP_DIR=${APP_DIR:-/opt/terrafield-atlas}

: "${RUNNER_TOKEN:?set RUNNER_TOKEN to a fresh runner registration token (valid ~1h)}"

for cmd in git curl tar docker; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "missing required command: $cmd" >&2; exit 1; }
done

if ! id -u "$RUNNER_USER" >/dev/null 2>&1; then
  useradd -m -s /bin/bash "$RUNNER_USER"
  echo "created user $RUNNER_USER"
fi
usermod -aG docker "$RUNNER_USER"

mkdir -p "$INSTALL_DIR"
if [ ! -x "$INSTALL_DIR/config.sh" ]; then
  VERSION="$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest \
    | grep '"tag_name":' | head -n 1 | sed -E 's/.*"v?([^"]+)".*/\1/')"
  [ -n "$VERSION" ] || { echo "could not resolve runner version" >&2; exit 1; }
  case "$(uname -m)" in
    x86_64) ARCH=linux-x64 ;;
    aarch64 | arm64) ARCH=linux-arm64 ;;
    *) echo "unsupported arch: $(uname -m)" >&2; exit 1 ;;
  esac
  echo "downloading actions-runner $VERSION ($ARCH)"
  curl -fsSL -o /tmp/actions-runner.tar.gz \
    "https://github.com/actions/runner/releases/download/v${VERSION}/actions-runner-${ARCH}-${VERSION}.tar.gz"
  tar xzf /tmp/actions-runner.tar.gz -C "$INSTALL_DIR"
  rm -f /tmp/actions-runner.tar.gz
fi
chown -R "$RUNNER_USER:$RUNNER_USER" "$INSTALL_DIR"

# The deploy job syncs source into APP_DIR and builds images as the runner
# user, so that directory must be writable by it. Running containers are
# unaffected by host ownership.
if [ -d "$APP_DIR" ]; then
  chown -R "$RUNNER_USER:$RUNNER_USER" "$APP_DIR"
  chmod 600 "$APP_DIR/.env" 2>/dev/null || true
fi

runuser -u "$RUNNER_USER" -- sh -c "cd '$INSTALL_DIR' && ./config.sh \
  --url '$REPO_URL' --token '$RUNNER_TOKEN' --name '$RUNNER_NAME' \
  --labels '$RUNNER_LABELS' --work _work --unattended --replace"

SERVICE_SRC="$(dirname "$0")/../systemd/github-runner.service"
[ -f "$SERVICE_SRC" ] || { echo "missing $SERVICE_SRC (run from a repo checkout)" >&2; exit 1; }
sed -e "s|__RUNNER_USER__|$RUNNER_USER|g" -e "s|__INSTALL_DIR__|$INSTALL_DIR|g" "$SERVICE_SRC" > /etc/systemd/system/github-runner.service
systemctl daemon-reload
systemctl enable --now github-runner.service
echo "github-runner installed; verify with: gh api repos/BROCKUGANDA/Terrafield-Atlas/actions/runners"
