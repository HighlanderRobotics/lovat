#!/usr/bin/env python3
"""Copy team 8033's non-training 2026casnf reports into the verified Lovat staging DB."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[3]
PROJECT = 'c210dce8-37af-4bf0-b1e0-7e28b30597c6'
STAGING = '1902828c-65ae-455c-90c8-5a370b7cedab'

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bun', default='bun')
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--shifts', action='store_true', help='Replace only the verified staging team/event shift plan from production')
    args = parser.parse_args()
    railway = shutil.which('railway')
    if not railway:
        raise SystemExit('Install and authenticate Railway CLI first')
    def command(*args):
        return json.loads(subprocess.check_output([railway, *args, '--json'], cwd=ROOT))
    if command('status')['id'] != PROJECT:
        raise SystemExit('Link the Lovat project before copying')
    stage = command('variables', '--service', 'Postgres', '--environment', STAGING)['DATABASE_URL']
    production = command('variables', '--service', 'Postgres', '--environment', 'production')['DATABASE_URL']
    a, b = urlparse(stage), urlparse(production)
    if not a.hostname or not a.port or a.hostname.endswith('.internal') or (a.hostname, a.port) == (b.hostname, b.port):
        raise SystemExit('Expected distinct public staging and production database endpoints')
    if subprocess.check_output([args.bun, '--version'], text=True).strip() != '1.4.4':
        raise SystemExit('Use the pinned Bun 1.4.4 runtime')
    env = os.environ.copy()
    env.update(DATABASE_URL=stage, LOVAT_PRODUCTION_READ_URL=production,
               LOVAT_COPY_SOURCE_TEAM='8033', LOVAT_COPY_EVENT='2026casnf',
               LOVAT_COPY_ENVIRONMENT='staging', LOVAT_COPY_DRY_RUN=str(args.dry_run).lower())
    script = 'apps/api/tools/copy-production-shifts.mjs' if args.shifts else 'apps/api/tools/copy-production-reports.mjs'
    subprocess.run([args.bun, script], cwd=ROOT, env=env, check=True)

if __name__ == '__main__':
    main()
