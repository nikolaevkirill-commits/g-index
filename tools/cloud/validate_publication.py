"""Fail closed before granting cloud data a Git commit; no arbitrary artifact paths."""
from pathlib import Path
from datetime import date,datetime,timezone,timedelta
import hashlib,json,re,subprocess
from kp_source_guard import reject_downgrade

def validate_paths(root):
    root=Path(root)
    registry='consumer_cloud/final_score_decisions.json'
    expected=subprocess.check_output(['git','show','HEAD:'+registry],cwd=root,text=True,encoding='utf-8')
    actual=root/registry
    if actual.is_symlink() or not actual.is_file() or actual.read_text('utf-8')!=expected:
        raise ValueError('Cloud artifact must not change expert decisions')
    allowed=r'consumer_cloud/(forecast\.json|sky\.json|space_weather\.json|market_proxy\.json|noaa/27-day-outlook\.txt|noaa/receipts/cloud\.json|noaa/bodies/[a-f0-9]{64}\.json)'
    for p in (root/'consumer_cloud').rglob('*'):
        if p.is_symlink():raise ValueError('Symlink in publication')
        rel=p.relative_to(root).as_posix()
        if p.is_file() and rel!=registry and not re.fullmatch(allowed,rel):raise ValueError('Unexpected publication path')


def _unique_keys(pairs):
    result={}
    for key,value in pairs:
        if key in result:raise ValueError('Duplicate publication JSON key')
        result[key]=value
    return result


def _reject_constant(value):
    raise ValueError('Non-finite publication JSON constant')


def read_forecast(path):
    return json.loads(Path(path).read_text('utf-8'),object_pairs_hook=_unique_keys,parse_constant=_reject_constant)


def availability_summary(feed):
    """Validate and count reported availability, never substitute a forecast.

    Missing dates and explicitly withheld scores are different facts.
    This is a release-integrity check, not a claim of predictive validation.
    """
    if feed.get('schema')!='independent_forecast_feed_v1':raise ValueError('Unknown publication schema')
    days=feed.get('days')
    if not isinstance(days,dict) or len(days)!=27:raise ValueError('Invalid horizon')
    parsed=[]
    for key in days:
        day=date.fromisoformat(key)
        if day.isoformat()!=key:raise ValueError('Invalid publication date')
        parsed.append(day)
    parsed.sort()
    if any(day!=parsed[0]+timedelta(days=i) for i,day in enumerate(parsed)):
        raise ValueError('Noncontiguous publication horizon')
    available=0
    reasons={}
    for day,row in days.items():
        if not isinstance(row,dict) or row.get('date')!=day:raise ValueError('Inconsistent publication date')
        channels=row.get('channels')
        if not isinstance(channels,dict) or set(channels)!={'source_formula'}:
            raise ValueError('Invalid publication channels')
        own=channels['source_formula']
        if not isinstance(own,dict) or type(own.get('available')) is not bool or 'value' not in own:
            raise ValueError('Invalid score availability')
        state=own.get('status')
        if not isinstance(state,str) or not state.strip():raise ValueError('Missing publication status')
        score=own['value']
        declared=row.get('source_formula_result')
        if not isinstance(declared,dict) or 'score' not in declared:raise ValueError('Missing formula result')
        if declared.get('authority')!='source_formula_unvalidated' or declared.get('expert_override_used') is not False:
            raise ValueError('Invalid formula-result authority')
        if own['available']:
            if type(score) is not int or not -3<=score<=3 or type(declared['score']) is not int or score!=declared['score']:
                raise ValueError('Invalid available score')
            if state.startswith('missing_'):raise ValueError('Missing-data row exposes a score')
            available+=1
        else:
            if score is not None or declared['score'] is not None:raise ValueError('Unavailable row exposes a score')
            if state=='missing_calendar' and (own.get('raw') is not None or own.get('factors')!=[]):
                raise ValueError('Missing-calendar row exposes partial calculation')
            reasons[state]=reasons.get(state,0)+1
    return {'target_days':len(days),'available':available,'unavailable':len(days)-available,
            'unavailable_by_status':reasons,'scope':'reported source availability, not predictive validation'}

def validate(root):
    root=Path(root)
    validate_paths(root)
    feed=read_forecast(root/'consumer_cloud/forecast.json')
    # Compare against publisher checkout, not only the earlier calculation checkout.
    previous=json.loads(subprocess.check_output(['git','show','HEAD:consumer_cloud/forecast.json'],cwd=root,text=True,encoding='utf-8'))
    reject_downgrade(previous,feed,datetime.now(timezone.utc))
    proof=feed.get('source_integrity',{})
    if feed.get('executor')!='github-actions-source-only-v1' or proof.get('status')!='PASS' or proof.get('replayed_days')!=27:raise ValueError('Missing replay proof')
    if proof.get('expert_model')!={'status':'PASS','version':'expert-factor-model-v2','replayed_days':27}:raise ValueError('Missing expert model replay')
    stamp=datetime.fromisoformat(feed['generated_at'])
    if stamp.tzinfo is None or not timedelta(0)<=datetime.now(timezone.utc)-stamp<=timedelta(hours=1):raise ValueError('Publication calculation is stale/future')
    summary=availability_summary(feed)
    receipt=json.loads((root/'consumer_cloud/noaa/receipts/cloud.json').read_text())
    if receipt['url']!='https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json':raise ValueError('Wrong NOAA source')
    if not re.fullmatch(r'bodies/[a-f0-9]{64}\.json',receipt['body']):raise ValueError('Unsafe receipt body')
    raw=(root/'consumer_cloud/noaa'/receipt['body']).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=receipt['sha256']:raise ValueError('NOAA raw bytes changed')
    for day,row in feed['days'].items():
        own=row['channels']['source_formula']
        model=own.get('expert_model',{})
        if own.get('model_version')!='expert-factor-model-v2' or model.get('date')!=day:raise ValueError('Missing active expert model')
        if own.get('available') and not model.get('applied_to_score'):raise ValueError('Expert model not replayed for score')
        if 'forecast_result' in row or row.get('source_formula_result',{}).get('score')!=(own.get('value') if own.get('available') else None):raise ValueError('Ambiguous or inconsistent formula result')
        if row['date']!=day or own.get('generated_at')!=feed['generated_at']:raise ValueError('Inconsistent calculation time/date')
        if own.get('available') and (type(own.get('value')) is not int or not -3<=own['value']<=3):raise ValueError('Invalid score')
        if own.get('kp_source_requirement')=='NOAA_3day_slots':
            if own.get('available') is not False or own.get('value') is not None or own.get('raw') is not None or own.get('factors')!=[] or row.get('source_formula_result',{}).get('score') is not None:
                raise ValueError('Withheld Kp date exposes a score')
            if own.get('status')!='missing_kp' or own.get('availability_reason')!='short_range_coverage_lost':raise ValueError('Unmarked Kp suppression')
        if own.get('validation')!='unvalidated_source_formula' or own.get('expert_override_used') is not False:raise ValueError('Invalid promotion claim')
    sky=root/'consumer_cloud/sky.json'
    if sky.exists():
        from sky_refresh import check
        check(json.loads(sky.read_text('utf-8')))
    weather=root/'consumer_cloud/space_weather.json'
    if weather.exists():
        from space_weather import check as check_weather
        check_weather(json.loads(weather.read_text('utf-8')))
    market=root/'consumer_cloud/market_proxy.json'
    if market.exists():
        from market_proxy import check as check_market
        check_market(json.loads(market.read_text('utf-8')))
    print('PUBLICATION_AVAILABILITY '+json.dumps(summary,sort_keys=True))
    return True

if __name__=='__main__':
    validate(Path.cwd())
    for line in subprocess.check_output(['git','status','--porcelain','--untracked-files=all'],text=True).splitlines():
        if not line[3:].startswith('consumer_cloud/'):raise ValueError('Unrelated working change')
    print('PASS isolated cloud publication')
