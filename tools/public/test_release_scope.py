import pathlib,subprocess,tempfile,unittest
from release_scope import classify, proven_base, verify_site, DATA

class ReleaseScope(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=pathlib.Path(self.temp.name)
        self.git('init','-q');self.git('config','user.email','test@example.invalid');self.git('config','user.name','scope test')
        self.commit('index.html','baseline');self.base=self.git('rev-parse','HEAD').strip()
    def tearDown(self):self.temp.cleanup()
    def git(self,*args):return subprocess.check_output(['git',*args],cwd=self.root,stderr=subprocess.DEVNULL,text=True)
    def commit(self,name,body):
        p=self.root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(body,encoding='utf-8');self.git('add','.');self.git('commit','-qm','fixture')
    def test_forecast_and_noaa_only(self):
        self.commit('consumer_cloud/forecast.json','{}');self.commit('consumer_cloud/noaa/bodies/'+'b'*64+'.json','{}')
        self.assertEqual(classify(self.base,self.root),'data')
    def test_registry_requires_full(self):
        self.commit('consumer_cloud/final_score_decisions.json','{}');self.assertEqual(classify(self.base,self.root),'full')
    def test_unknown_cloud_file_requires_full(self):
        self.commit('consumer_cloud/new.js','x');self.assertEqual(classify(self.base,self.root),'full')
    def test_failed_runtime_then_data_does_not_hide_runtime(self):
        self.commit('index.html','changed');self.commit('consumer_cloud/forecast.json','{}')
        self.assertEqual(classify(self.base,self.root),'full')
    def test_missing_api_result_and_unknown_commit(self):
        for b in ['', 'null', 'bad', '0'*40]:self.assertEqual(classify(b,self.root),'full')
    def test_same_revision_rerun_requires_full(self):self.assertEqual(classify(self.base,self.root),'full')
    def test_nonancestor_requires_full(self):
        self.commit('unrelated','x');other=self.git('rev-parse','HEAD').strip();self.git('checkout','-q',self.base)
        self.commit('consumer_cloud/forecast.json','{}');self.assertEqual(classify(other,self.root),'full')


    def test_cloud_bundle(self):
        for file in ['forecast.json','sky.json','space_weather.json','market_proxy.json',
                     'noaa/27-day-outlook.txt','noaa/receipts/cloud.json','noaa/bodies/'+'e'*64+'.json']:
            self.commit('consumer_cloud/'+file,'{}')
        self.assertEqual(classify(self.base,self.root),'data')
        self.commit('consumer_cloud/noaa/script.js','{}')
        self.assertEqual(classify(self.base,self.root),'full')

    def test_uncommitted_shell_is_not_a_data_refresh(self):
        self.commit('consumer_cloud/sky.json','{}')
        (self.root/'index.html').write_text('uncommitted')
        self.assertEqual(classify(self.base,self.root),'full')
        self.git('add','index.html')
        self.assertEqual(classify(self.base,self.root),'full')

    def test_untrusted_names(self):
        for name in ('noaa/bodies/bad.json','noaa/receipts/extra.json','../index.html',
                     'forecast.json.js','sky.json/other','final_score_decisions.json'):
            self.assertIsNone(DATA.fullmatch('consumer_cloud/'+name))

    def test_rename_and_delete_are_not_refreshes(self):
        self.git('mv','index.html','consumer.json')
        self.git('commit','-qm','move')
        self.assertEqual(classify(self.base,self.root),'full')
        self.commit('consumer_cloud/sky.json','{}')
        baseline=self.git('rev-parse','HEAD').strip()
        self.git('rm','-q','consumer_cloud/sky.json')
        self.git('commit','-qm','delete')
        self.assertEqual(classify(baseline,self.root),'full')

    def test_rename_into_allowed_path(self):
        self.git('mv','index.html','consumer.json')
        self.git('commit','-qm','rename')
        baseline=self.git('rev-parse','HEAD').strip()
        (self.root/'consumer_cloud').mkdir()
        self.git('mv','consumer.json','consumer_cloud/forecast.json')
        self.git('commit','-qm','move to data')
        self.assertEqual(classify(baseline,self.root),'full')

    def test_deployment_evidence(self):
        def job(name,*steps):
            return dict(name=name,conclusion='success',steps=[dict(name=s,conclusion='success') for s in steps])
        run=dict(event='push',headBranch='deploy',headSha=self.base,conclusion='success',jobs=[
            job('checks','Run node tools/public/verify_shared_clock.cjs','Run python tools/public/build_pages.py'),
            job('deploy','Verify published runtime and decisions','Verify published feed')])
        def query(*args):
            if args[1]=='view':return run
            return [dict(databaseId=42,headSha=self.base)]
        self.assertEqual(proven_base('owner/app',query),self.base)
        for key,bad in [('event','workflow_dispatch'),('headSha','0'*40),('conclusion','failure'),('headBranch','other')]:
            original=run[key];run[key]=bad
            self.assertEqual(proven_base('owner/app',query),'')
            run[key]=original
        for j in run['jobs']:
            for step in j['steps']:
                step['conclusion']='skipped'
                self.assertEqual(proven_base('owner/app',query),'')
                step['conclusion']='success'

    def test_built_inventory(self):
        site=self.root/'_site';site.mkdir()
        (site/'.nojekyll').touch()
        index=site/'index.html';index.write_bytes(b'baseline')
        verify_site(self.root)
        index.write_bytes(b'different')
        with self.assertRaises(ValueError):verify_site(self.root)
        index.unlink()
        with self.assertRaises(ValueError):verify_site(self.root)
        index.write_bytes(b'baseline')
        (site/'extra.js').touch()
        with self.assertRaises(ValueError):verify_site(self.root)

if __name__=='__main__':unittest.main(verbosity=2)
