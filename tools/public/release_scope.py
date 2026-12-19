"""Classify a release against a successful gated ancestor; unknown evidence stays full."""
import argparse, pathlib, re, subprocess, sys
CLOUD = pathlib.Path(__file__).resolve().parents[1] / 'cloud'
sys.path.insert(0, str(CLOUD))
CONTEXT = {'consumer_cloud/'+x+'.json' for x in ('sky','market_proxy','space_weather')}
NOAA = re.compile(r'consumer_cloud/noaa/(?:27-day-outlook\.txt|receipts/cloud\.json|bodies/[a-f0-9]{64}\.json)')
FORECAST = 'consumer_cloud/forecast.json'

def classify(baseline, root='.', *, cloud_sha=''):
    if not re.fullmatch(r'[0-9a-fA-F]{40}', baseline or ''):
        return 'full'
    def git(*args):
        return subprocess.check_output(['git', *args], cwd=root, stderr=subprocess.DEVNULL)
    try:
        git('merge-base', '--is-ancestor', baseline, 'HEAD')
        paths = git('diff', '--no-renames', '--name-only', '-z', baseline, 'HEAD').decode('utf-8').split('\0')
    except (OSError, subprocess.CalledProcessError, UnicodeError):
        return 'full'
    paths = [p for p in paths if p]
    changed=set(paths)
    if not cloud_sha:
        return 'data' if paths and all(p == FORECAST or p.startswith('consumer_cloud/noaa/') for p in paths) else 'full'
    if FORECAST not in changed or any(p != FORECAST and p not in CONTEXT and not NOAA.fullmatch(p) for p in changed):
        return 'full'
    if git('rev-parse','HEAD').decode().strip()!=cloud_sha:
        return 'full'
    # Recheck the exact committed payload, including replay, active model,
    # source digests, context schemas, and downgrade against the real parent.
    from validate_publication import validate
    if git('diff','--name-only','--diff-filter=DT','--no-renames',baseline,'HEAD').strip():
        return 'full'
    validate(pathlib.Path(root),previous_ref='HEAD^')
    return 'data'

if __name__ == '__main__':
    p=argparse.ArgumentParser();p.add_argument('--baseline',default='');p.add_argument('--github-output',type=pathlib.Path)
    p.add_argument('--cloud-sha',default='')
    a=p.parse_args()
    mode=classify(a.baseline,cloud_sha=a.cloud_sha) if a.cloud_sha else 'full'
    print(f'baseline={a.baseline or "unknown"} mode={mode}')
    if a.github_output:
        with a.github_output.open('a',encoding='utf-8') as f:f.write(f'mode={mode}\n')
