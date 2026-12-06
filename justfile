# Shortcuts for Second Wind. Run `just` to list them.
# Settings (HA_TOKEN, HA_URL, HA_DASHBOARD, HA_DEPLOY) come from .env.local.

set dotenv-load
set dotenv-filename := ".env.local"

# List the commands
default:
    @just --list --unsorted

# Install dependencies and create .env.local from the example
setup:
    npm install
    @test -f .env.local || (cp .env.example .env.local && echo "Created .env.local: put your HA_TOKEN in it")

# Dev server with live reload, also reachable from other devices on the network
dev:
    npm run dev

# Dev server against a simulated Home Assistant: no server or token needed
demo file=env("HA_DASHBOARD", "dashboard.html"):
    HA_DEMO=1 HA_URL= HA_TOKEN= HA_DASHBOARD={{ quote(file) }} npx vite --host

# Production build (default: dashboard.html → dist/)
build file=env("HA_DASHBOARD", "dashboard.html") out="dist":
    HA_DASHBOARD={{ quote(file) }} npx vite build --outDir {{ quote(out) }}

# Lint: flags browser APIs and CSS that old browsers lack
lint:
    npm run lint

# Type-check the TypeScript
typecheck:
    npm run typecheck

# Unit tests (compiler, formatting, navigation, translations); `just test format` runs one file
test *args:
    npx vitest run {{ args }}

# Browser tests against a fake Home Assistant, on the modern and old-browser bundles
e2e *args:
    npx playwright test {{ args }}

# Type-check, unit tests, build, ES5 and size checks (what CI runs, with lint and e2e)
check:
    npm run check

# Build and serve dist/, also for testing on old devices
preview: build
    npm run preview

# Build the example dashboards as demos (the GitHub Pages site) into dist-site/ and serve it
site:
    npm run site
    npx vite preview --outDir dist-site --host

# Build and copy to Home Assistant: a local path or user@host:path (default: HA_DEPLOY)
deploy target=env("HA_DEPLOY", ""): build
    #!/usr/bin/env bash
    set -euo pipefail
    target={{ quote(target) }}
    if [ -z "$target" ]; then
      echo "Where to? Set HA_DEPLOY in .env.local or run: just deploy <path or user@host:path>" >&2
      exit 1
    fi
    rsync -rt --delete dist/ "${target%/}/"
    echo "Deployed to $target"

# Remove build and test output
clean:
    rm -rf dist dist-* test-results playwright-report
