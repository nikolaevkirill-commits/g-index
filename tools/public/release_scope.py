"""A cloud refresh may reuse only a proven, unchanged UI release."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

# Keep in sync with tools/cloud/validate_publication.py. Never match a directory.
DATA = re.compile(r'consumer_cloud/(?:forecast\.json|sky\.json|space_weather\.json|market_proxy\.json|noaa/27-day-outlook\.txt|noaa/receipts/cloud\.json|noaa/bodies/[a-f0-9]{64}\.json)')
SHA = re.compile('[0-9a-f]{40}')


def git(root, *args):
    return subprocess.check_output(['git', *args], cwd=root, stderr=subprocess.DEVNULL)


def classify(baseline, root='.'):
    if not SHA.fullmatch(baseline or ''):
        return 'full'
    try:
        git(root, 'merge-base', '--is-ancestor', baseline, 'HEAD')
        # An unstaged or staged shell is not what the checkout proof covers.
        git(root,'diff','--quiet','HEAD','--')
        diff = git(root, 'diff', '--no-renames', '--raw', '--no-abbrev', '-z', baseline, 'HEAD').decode().split('\0')
        if len(diff) < 3 or diff[-1] or len(diff) % 2 != 1:
            return 'full'
        for header, path in zip(diff[::2], diff[1::2]):
            # No deletes, symlinks, mode changes, renames or unknown NOAA files.
            old, new, _, _, status = header.split()
            if (old, new, status) not in {(':000000','100644','A'),(':100644','100644','M')} or not DATA.fullmatch(path):
                return 'full'
        return 'data'
    except (OSError, subprocess.CalledProcessError, ValueError):
        return 'full'


def gh(*args):
    return json.loads(subprocess.check_output(['gh', *args], timeout=25))


def proven_base(repo, query=gh):
    # A reusable workflow's headSha can describe the caller. Only a direct
    # push uses github.sha as both checkout and publication revision.
    runs = query('run','list','--repo',repo,'--workflow','gated-pages.yml',
                 '--branch','deploy','--event','push','--status','success',
                 '--limit','1','--json','databaseId,headSha')
    if not runs:
        return ''
    run = query('run','view',str(runs[0]['databaseId']),'--repo',repo,
                '--json','event,headBranch,headSha,conclusion,jobs')
    if (run['event'],run['headBranch'],run['headSha'],run['conclusion']) != ('push','deploy',runs[0]['headSha'],'success'):
        return ''
    jobs = {job['name']: job for job in run['jobs']}
    for name, required in {
        'checks': {'Run node tools/public/verify_shared_clock.cjs','Run python tools/public/build_pages.py'},
        'deploy': {'Verify published runtime and decisions','Verify published feed'},
    }.items():
        job = jobs[name]
        if job['conclusion']!='success' or not required.issubset(
                step['name'] for step in job['steps'] if step['conclusion']=='success'):
            return ''
    return run['headSha']


def verify_site(root):
    # build_pages.py copies tracked bytes. Verify the exact artifact, including
    # the registry, packed scripts and the data, after all tests have run.
    root = Path(root)
    site = root / '_site'
    expected = {'.nojekyll': hashlib.sha1(b'blob 0\0').hexdigest()}
    for entry in git(root,'ls-tree','-rz','HEAD').split(b'\0'):
        if not entry:
            continue
        attrs, name = entry.decode().split('\t',1)
        if name.startswith(('.github/','tools/','tests/')) or name in {
                'PUBLIC_ASSET_ALLOWLIST.json','.gitattributes','.gitignore','_config.yml'}:
            continue
        mode, kind, oid = attrs.split()
        if mode not in ('100644','100755') or kind!='blob':
            raise ValueError('Unexpected object: '+name)
        expected[name]=oid
    if site.is_symlink():
        raise ValueError('Invalid output root')
    for path in site.rglob('*'):
        if path.is_symlink():
            raise ValueError('Symlink in output')
        if path.is_dir():
            continue
        data=path.read_bytes()
        oid=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
        name=path.relative_to(site).as_posix()
        if expected.pop(name,None)!=oid:
            raise ValueError('Unexpected or changed asset: '+name)
    if expected:
        raise ValueError('Missing asset: '+next(iter(expected)))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--baseline',default='')
    p.add_argument('--cloud-sha',default='')
    p.add_argument('--github-output',type=Path)
    p.add_argument('--verify-site',action='store_true')
    a=p.parse_args()
    if a.verify_site:
        verify_site('.')
        print('PASS exact site inventory and Git bytes')
        raise SystemExit
    baseline=a.baseline
    if a.cloud_sha:
        if not SHA.fullmatch(a.cloud_sha) or git('.','rev-parse','HEAD').decode().strip()!=a.cloud_sha:
            raise SystemExit('Wrong cloud revision')
        try:
            baseline=proven_base(os.environ['GITHUB_REPOSITORY'])
        except (KeyError, IndexError, TypeError, ValueError, OSError, subprocess.SubprocessError):
            baseline=''
    mode=classify(baseline)
    print(f'baseline={baseline or "unknown"} mode={mode}')
    if a.github_output:
        with a.github_output.open('a',encoding='utf-8') as f:
            f.write(f'mode={mode}\n')
