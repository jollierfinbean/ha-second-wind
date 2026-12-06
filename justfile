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

# Production build (default: dashboard.html → dist/)
build file=env("HA_DASHBOARD", "dashboard.html") out="dist":
    HA_DASHBOARD={{ quote(file) }} npx vite build --outDir {{ quote(out) }}

# Lint: flags browser APIs and CSS that old browsers lack
lint:
    npm run lint

# Type-check the TypeScript
typecheck:
    npm run typecheck

# Type-check, build and check that the old-browser bundle is plain ES5 (what CI runs)
check:
    npm run check

# Build and serve dist/, also for testing on old devices
preview: build
    npm run preview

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

# Remove build output
clean:
    rm -rf dist dist-*
