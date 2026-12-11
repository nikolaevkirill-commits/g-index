"""Reject silent short-range -> outlook regressions; never refresh old data."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import copy
import hashlib
import json
import re


def requires_slots(own):
    return own.get('kp_source_requirement') == 'NOAA_3day_slots' or (
        own.get('available') and (own.get('kp_input') or {}).get('source', own.get('kp_source')) == 'NOAA_3day_slots')


def suppress_downgrades(previous, candidate, now):
    """Availability projection, not recalculation or reuse of expired scores."""
    if now.tzinfo is None:
        raise ValueError('Timezone required')
    result = copy.deepcopy(candidate)
    today = now.astimezone(ZoneInfo('Europe/Kyiv')).date().isoformat()
    withheld = []
    for day, row in result.get('days', {}).items():
        old = previous.get('days', {}).get(day, {}).get('channels', {}).get('source_formula', {})
        own = row.get('channels', {}).get('source_formula', {})
        source = (own.get('kp_input') or {}).get('source', own.get('kp_source'))
        if day < today or not requires_slots(old) or source == 'NOAA_3day_slots':
            continue
        own.update(available=False, value=None, raw=None, factors=[], status='missing_kp',
                   kp_input=None, kp_source=None, kp_daily_max=None, kp_timezone=None,
                   noaa_issued_at=None, noaa_retrieved_at=None,
                   kp_source_requirement='NOAA_3day_slots',
                   availability_reason='short_range_coverage_lost')
        row['source_formula_result'] = {'score':None, 'authority':'source_formula_unvalidated', 'expert_override_used':False}
        withheld.append(day)
    result['availability_projection'] = {'policy':'no_short_range_downgrade_v1', 'withheld_dates':withheld,
        'scope':'Source replay precedes availability suppression; no replacement score is introduced'}
    return result


def reject_downgrade(previous, candidate, now):
    if now.tzinfo is None:
        raise ValueError('Timezone required')
    today = now.astimezone(ZoneInfo('Europe/Kyiv')).date().isoformat()
    regressions = []
    for day, old_row in previous.get('days', {}).items():
        if day < today:
            continue
        old = old_row.get('channels', {}).get('source_formula', {})
        new = candidate.get('days', {}).get(day, {}).get('channels', {}).get('source_formula', {})
        old_source = (old.get('kp_input') or {}).get('source', old.get('kp_source'))
        new_source = (new.get('kp_input') or {}).get('source', new.get('kp_source'))
        if requires_slots(old) and new.get('available') and new_source == 'NOAA_27day_outlook':
            regressions.append(day)
    if regressions:
        raise ValueError('Kp source downgrade blocked for ' + ', '.join(regressions) +
                         '; published feed retains its original timestamps and expires normally')
    return True

# The JSON product has slot validity times but no publication time. Match the
# forecast rows to the explicitly dated SWPC bulletin before attributing it.
BULLETIN_URL = 'https://services.swpc.noaa.gov/text/3-day-forecast.txt'
MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()


def bulletin_evidence(raw, body, retrieved_at):
    if len(raw) > 32768:
        raise ValueError('Oversized NOAA bulletin')
    text = raw.decode('ascii')
    lines = [line for line in text.splitlines() if line.strip()]
    if not lines or lines[0].strip() != ':Product: 3-Day Forecast':
        raise ValueError('Unexpected NOAA bulletin product')
    stamp = re.findall(r'^:Issued:[ \t]+(\d{4}) ([A-Z][a-z]{2}) (\d{1,2}) (\d{2})(\d{2}) UTC[ \t]*$', '\n'.join(lines), re.M)
    if len(stamp) != 1:
        raise ValueError('Missing or ambiguous NOAA issue')
    year, month, day, hour, minute = stamp[0]
    issued = datetime(int(year), MONTHS.index(month)+1, int(day), int(hour), int(minute), tzinfo=timezone.utc)
    received = datetime.fromisoformat(retrieved_at)
    if received.tzinfo is None or not timedelta(0) <= received-issued < timedelta(days=1):
        raise ValueError('Bulletin outside receipt window')
    header = next((i for i,line in enumerate(lines) if line.startswith('NOAA Kp index breakdown ')), None)
    if header is None or len(lines) < header+10:
        raise ValueError('Missing Kp table')
    columns = [str(int(p)) if p.isdecimal() else p for p in lines[header+1].split()]
    for shift in (0, 1):
        dates = [issued.date()+timedelta(days=k+shift) for k in range(3)]
        if columns == [part for d in dates for part in (MONTHS[d.month-1], str(d.day))]:
            break
    else:
        raise ValueError('Unexpected bulletin coverage')
    table = {}
    for hour in range(0,24,3):
        row = re.fullmatch(r'\s*(\d\d)-(\d\d)UT\s+([\d.]+)(?:\s*\(G[1-5]\))?\s+([\d.]+)(?:\s*\(G[1-5]\))?\s+([\d.]+)(?:\s*\(G[1-5]\))?\s*', lines[header+2+hour//3])
        if not row or int(row[1]) != hour or int(row[2]) != (hour+3)%24:
            raise ValueError('Invalid bulletin interval')
        for d,value in zip(dates,row.groups()[2:]):
            instant = datetime(d.year,d.month,d.day,hour,tzinfo=timezone.utc)
            table[instant] = float(value)
    matches = set()
    for slot in json.loads(body):
        if slot.get('observed') != 'predicted':
            continue
        instant=datetime.fromisoformat(slot['time_tag'].replace('Z','+00:00'))
        instant=instant.replace(tzinfo=instant.tzinfo or timezone.utc)
        if instant not in table:
            continue
        if instant in matches or not abs(float(slot['kp'])-table[instant]) <= .005:
            raise ValueError('JSON and bulletin predictions disagree')
        matches.add(instant)
    if len(matches) < 8 or matches != {instant for instant in table if instant >= min(matches)}:
        raise ValueError('Incomplete forecast overlap')
    return {'url': BULLETIN_URL, 'issued_at': issued.isoformat(), 'matched_slots': len(matches),
            'table_sha256': hashlib.sha256(body).hexdigest(),
            'coverage_from': min(table).isoformat(), 'coverage_until': (max(table)+timedelta(hours=3)).isoformat(),
            'sha256': hashlib.sha256(raw).hexdigest(), 'text': text}
