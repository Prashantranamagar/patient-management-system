#!/usr/bin/env bash
# Deploy one release to Render through deploy hooks, wait for it, then smoke-test it.
#
# Order: API first (it runs the migrations), then the dashboard. Each service is
# considered live only when it reports the expected release, so an old instance that
# is still answering never passes for the new one.
#
# Required environment:
#   RELEASE                 commit SHA being deployed (images are tagged with it)
#   API_IMAGE, WEB_IMAGE    image names without tag, e.g. ghcr.io/owner/patient-intake-api
#   API_PUBLIC_URL          e.g. https://patient-intake-api.onrender.com
#   WEB_PUBLIC_URL          e.g. https://patient-intake-web.onrender.com
#   RENDER_API_DEPLOY_HOOK  secret deploy hook URL of the API service
#   RENDER_WEB_DEPLOY_HOOK  secret deploy hook URL of the dashboard service
# Optional:
#   WAIT_TIMEOUT_SECONDS    per service, default 600 (cold start + image pull + migrations)
#   POLL_INTERVAL_SECONDS   default 10
set -euo pipefail

: "${RELEASE:?}" "${API_IMAGE:?}" "${WEB_IMAGE:?}" "${API_PUBLIC_URL:?}" "${WEB_PUBLIC_URL:?}"
: "${RENDER_API_DEPLOY_HOOK:?}" "${RENDER_WEB_DEPLOY_HOOK:?}"
WAIT_TIMEOUT_SECONDS="${WAIT_TIMEOUT_SECONDS:-600}"
POLL_INTERVAL_SECONDS="${POLL_INTERVAL_SECONDS:-10}"
API_PUBLIC_URL="${API_PUBLIC_URL%/}"
WEB_PUBLIC_URL="${WEB_PUBLIC_URL%/}"

log() { printf '%s %s\n' "$(date -u +%H:%M:%S)" "$*"; }
fail() { printf '::error::%s\n' "$*"; exit 1; }

urlencode() { python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"; }

# Trigger a deploy of a specific image. The hook URL already carries "?key=...".
# The hook itself is never printed (GitHub also masks it as a secret).
trigger_deploy() {
  local name="$1" hook="$2" image="$3"
  log "Deploying ${name}: ${image}"
  curl -fsS -X POST --max-time 30 --retry 3 --retry-all-errors \
    -o /dev/null "${hook}&imgURL=$(urlencode "${image}")" \
    || fail "Render rejected the ${name} deploy hook call"
}

# Poll until check_fn succeeds or the timeout passes.
wait_until() {
  local name="$1" check_fn="$2" deadline=$((SECONDS + WAIT_TIMEOUT_SECONDS))
  until "${check_fn}"; do
    if ((SECONDS >= deadline)); then
      fail "${name} did not report release ${RELEASE} within ${WAIT_TIMEOUT_SECONDS}s. Free instances can be slow to wake: check the Render dashboard, then re-run this job."
    fi
    sleep "${POLL_INTERVAL_SECONDS}"
  done
  log "${name} is live with release ${RELEASE}"
}

api_is_live() {
  local release
  release="$(curl -fsS --max-time 20 "${API_PUBLIC_URL}/health" 2>/dev/null \
    | python3 -c 'import json, sys; print(json.load(sys.stdin).get("release", ""))' 2>/dev/null)" || return 1
  [[ "${release}" == "${RELEASE}" ]] || return 1
  curl -fsS --max-time 20 -o /dev/null "${API_PUBLIC_URL}/health/ready"
}

web_is_live() {
  curl -fsS --max-time 20 -D - -o /dev/null "${WEB_PUBLIC_URL}/" 2>/dev/null \
    | tr -d '\r' | grep -qi "^x-release: ${RELEASE}$"
}

header() {  # header <url> <name> [extra curl args...] -> prints the header value (lower-cased name match)
  local url="$1" name="$2"; shift 2
  curl -fsS --max-time 20 -D - -o /dev/null "$@" "${url}" | tr -d '\r' \
    | awk -v n="$(printf '%s' "${name}" | tr '[:upper:]' '[:lower:]')" -F': ' 'tolower($1) == n { print $2 }'
}

smoke_tests() {
  log "Smoke tests"
  local csp limit cache origin
  csp="$(header "${WEB_PUBLIC_URL}/patients" Content-Security-Policy)"
  [[ "${csp}" == *"nonce-"* ]] || fail "Dashboard CSP header is missing or has no nonce"

  curl -fsS --max-time 20 -o /dev/null "${API_PUBLIC_URL}/health/ready" || fail "API readiness check failed"

  limit="$(header "${API_PUBLIC_URL}/patients" X-RateLimit-Limit)"
  [[ -n "${limit}" ]] || fail "GET /patients has no X-RateLimit-Limit header (rate limiting off?)"
  cache="$(header "${API_PUBLIC_URL}/patients" Cache-Control)"
  [[ "${cache}" == *"no-store"* ]] || fail "GET /patients is cacheable (Cache-Control: ${cache})"

  origin="$(header "${API_PUBLIC_URL}/patients" Access-Control-Allow-Origin -H "Origin: ${WEB_PUBLIC_URL}")"
  [[ "${origin}" == "${WEB_PUBLIC_URL}" ]] || fail "API does not allow CORS from ${WEB_PUBLIC_URL} (check CORS_ORIGINS on Render)"
  log "Smoke tests passed"
}

trigger_deploy "API" "${RENDER_API_DEPLOY_HOOK}" "${API_IMAGE}:${RELEASE}"
wait_until "API" api_is_live
trigger_deploy "dashboard" "${RENDER_WEB_DEPLOY_HOOK}" "${WEB_IMAGE}:${RELEASE}"
wait_until "Dashboard" web_is_live
smoke_tests
