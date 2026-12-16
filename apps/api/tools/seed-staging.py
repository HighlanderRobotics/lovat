#!/usr/bin/env python3
"""Run the reviewed rewrite examples against the verified Lovat staging database."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlparse

PROJECT = "c210dce8-37af-4bf0-b1e0-7e28b30597c6"
STAGING = "1902828c-65ae-455c-90c8-5a370b7cedab"
ROOT = Path(__file__).resolve().parents[3]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bun", default="bun")
    parser.add_argument("--only", choices=["catalog", "dashboard", "all"], default="all")
    args = parser.parse_args()
    railway = shutil.which("railway")
    if not railway:
        raise SystemExit("Install and authenticate Railway CLI first")
    def railway_json(*command):
        return json.loads(subprocess.check_output([railway, *command, "--json"], cwd=ROOT))
    status = railway_json("status")
    if status["id"] != PROJECT:
        raise SystemExit("Link the Lovat Railway project before seeding")
    def variables(service, environment):
        return railway_json("variables", "--service", service, "--environment", environment)
    staging = variables("Postgres", STAGING)
    production = variables("Postgres", "production")
    api = variables("api", STAGING)
    target = urlparse(staging["DATABASE_URL"])
    other = urlparse(production["DATABASE_URL"])
    if not target.hostname or not target.port or target.hostname.endswith(".internal"):
        raise SystemExit("Expected a public staging database endpoint")
    if (target.hostname, target.port) == (other.hostname, other.port):
        raise SystemExit("Staging and production must have distinct database endpoints")
    if subprocess.check_output([args.bun, "--version"], text=True).strip() != "1.4.4":
        raise SystemExit("Use the pinned Bun 1.4.4 runtime")
    env = os.environ.copy()
    env.update(DATABASE_URL=staging["DATABASE_URL"], TBA_KEY=api["TBA_KEY"],
               LOVAT_SEED_ENVIRONMENT="staging", LOVAT_SEED_DATABASE_HOST=target.hostname,
               LOVAT_SEED_DATABASE_PORT=str(target.port))
    commands = {
        "catalog": "apps/worker/src/seed-rewrite-staging.ts",
        "dashboard": "apps/api/tools/seed-dashboard-staging.mjs",
    }
    for name, path in commands.items():
        if args.only in (name, "all"):
            subprocess.run([args.bun, path], cwd=ROOT, env=env, check=True)

if __name__ == "__main__":
    main()
