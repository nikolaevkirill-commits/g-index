from pathlib import Path
import copy,json,subprocess,tempfile,unittest
from datetime import date,timedelta
from validate_publication import validate_paths,availability_summary,read_forecast
class Paths(unittest.TestCase):
 def test_artifact_boundary(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);r=p/'consumer_cloud/final_score_decisions.json';r.parent.mkdir();r.write_text('{"decisions": []}\n')
   subprocess.run(['git','init','-q',d],check=True)
   subprocess.run(['git','-C',d,'add','.'],check=True)
   subprocess.run(['git','-C',d,'-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','fixture'],check=True)
   validate_paths(p)
   r.write_text('{"decisions": [1]}\n')
   with self.assertRaisesRegex(ValueError,'must not change'):validate_paths(p)
   r.unlink()
   with self.assertRaisesRegex(ValueError,'must not change'):validate_paths(p)
   r.write_text('{"decisions": []}\n');x=r.parent/'unapproved.json';x.write_text('{}')
   with self.assertRaisesRegex(ValueError,'Unexpected'):validate_paths(p)
class Availability(unittest.TestCase):
 def feed(self):
  start=date(2026,12,31)
  days={}
  for i in range(27):
   day=(start+timedelta(days=i)).isoformat()
   value=-3 if i==0 else None
   days[day]={'date':day,'channels':{'source_formula':{
      'available':i==0,'value':value,'status':'calculated_short_range' if i==0 else 'missing_calendar',
      'raw':-4 if i==0 else None,'factors':[{'factor':'test','value':-4}] if i==0 else []}},
      'source_formula_result':{'score':value,'authority':'source_formula_unvalidated','expert_override_used':False}}
  return {'schema':'independent_forecast_feed_v1','days':days}
 def row(self,feed):
  return feed['days']['2027-01-01']
 def test_calendar_gap_counts_and_no_mutation(self):
  feed=self.feed();original=copy.deepcopy(feed)
  report=availability_summary(feed)
  self.assertEqual((report['target_days'],report['available'],report['unavailable']),(27,1,26))
  self.assertEqual(report['unavailable_by_status'],{'missing_calendar':26})
  self.assertEqual(feed,original)
 def test_unavailable_cannot_expose_zero_or_boolean(self):
  for score in (0,False,2):
   with self.subTest(score=score):
    f=self.feed();self.row(f)['channels']['source_formula']['value']=score
    with self.assertRaisesRegex(ValueError,'Unavailable row exposes'):availability_summary(f)
 def test_missing_calendar_cannot_be_available(self):
  f=self.feed();r=self.row(f);r['channels']['source_formula'].update(available=True,value=1);r['source_formula_result']['score']=1
  with self.assertRaisesRegex(ValueError,'Missing-data row exposes'):availability_summary(f)
 def test_missing_calendar_cannot_have_partial_raw(self):
  f=self.feed();self.row(f)['channels']['source_formula']['raw']=0
  with self.assertRaisesRegex(ValueError,'partial calculation'):availability_summary(f)
 def test_available_score_requires_exact_integer_and_result(self):
  for score in (True,1.0):
   with self.subTest(score=score):
    f=self.feed();r=f['days']['2026-12-31'];r['channels']['source_formula']['value']=score;r['source_formula_result']['score']=score
    with self.assertRaisesRegex(ValueError,'Invalid available score'):availability_summary(f)
 def test_malformed_availability_and_result(self):
  for key,value in [('available','false'),('available',0),('status','')]:
   with self.subTest(key=key,value=value):
    f=self.feed();self.row(f)['channels']['source_formula'][key]=value
    with self.assertRaises(ValueError):availability_summary(f)
  f=self.feed();del self.row(f)['source_formula_result']['score']
  with self.assertRaisesRegex(ValueError,'Missing formula result'):availability_summary(f)
 def test_horizon_gap_and_malformed_date(self):
  f=self.feed();r=f['days'].pop('2027-01-01');r['date']='2027-01-27';f['days'][r['date']]=r
  with self.assertRaisesRegex(ValueError,'Noncontiguous'):availability_summary(f)
  f=self.feed();r=f['days'].pop('2027-01-01');r['date']='20270101';f['days'][r['date']]=r
  with self.assertRaisesRegex(ValueError,'Invalid publication date'):availability_summary(f)
 def test_formula_result_authority_cannot_claim_expert(self):
  f=self.feed();self.row(f)['source_formula_result']['authority']='expert_pdf'
  with self.assertRaisesRegex(ValueError,'Invalid formula-result authority'):availability_summary(f)
 def test_nonfinite_json_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'forecast.json';p.write_text('{"value":NaN}')
   with self.assertRaisesRegex(ValueError,'Non-finite'):read_forecast(p)
 def test_duplicate_json_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'forecast.json';p.write_text('{"days":{"2027-01-01":{},"2027-01-01":{}}}')
   with self.assertRaisesRegex(ValueError,'Duplicate'):read_forecast(p)
if __name__=='__main__':unittest.main()
