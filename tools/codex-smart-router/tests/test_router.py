import contextlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import router
from classifier import classify, select
from validator import validate
from token_tracker import connect

class Routing(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="router spaces ")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.models = json.loads((router.ROOT/"config/models.json").read_text())
        self.rules = json.loads((router.ROOT/"config/routing-rules.json").read_text())
        self.catalog = {m:["low","medium","high"] for s in self.models.values() for m in s["models"]}

    def test_levels(self):
        for task, tier in [("ajuste texto","eco"),("implemente a interface","balanced"),("auditoria de segurança","quality")]:
            self.assertEqual(classify(task,self.rules),tier)
            self.assertEqual(select(tier,self.models,self.catalog)[0],self.models[tier]["models"][0])

    def test_missing(self):
        with self.assertRaises(ValueError): select("eco",self.models,{})
        with self.assertRaises(ValueError): select("eco",self.models,self.catalog,effort="xhigh")
        del self.catalog["gpt-6-luna"]
        self.assertEqual(select("eco",self.models,self.catalog)[0],"gpt-5.6-luna")

    def route(self, auth=True, executed=True, results=()):
        db=connect(self.root/"test.db")
        self.addCleanup(db.close)
        stack=contextlib.ExitStack()
        self.addCleanup(stack.close)
        for name,value in {"cli":"codex","catalog":self.catalog,"checks":[("lint",[])],"run":SimpleNamespace(returncode=0,stdout="ChatGPT" if auth else "",stderr=""),"connect":db}.items():
            stack.enter_context(patch.object(router,name,return_value=value))
        exec_mock=stack.enter_context(patch.object(router,"execute",return_value=(executed,"ok",{"input_tokens":5})))
        stack.enter_context(patch.object(router,"validate",side_effect=results))
        output=io.StringIO()
        with contextlib.redirect_stdout(output):
            code=router.main(["corrija texto confidencial"])
        return code,exec_mock,output.getvalue(),db

    def test_recovery(self):
        code,ex,out,db=self.route(results=[("falha de validação","lint"),("validado","")])
        self.assertEqual(code,0)
        self.assertEqual(ex.call_count,2)
        self.assertIn("lint",ex.call_args.args[3])
        self.assertIn("Troca automática",out)
        self.assertNotIn("confidencial",str(db.execute("SELECT * FROM runs").fetchall()))

    def test_limit(self):
        code,ex,_,_=self.route(results=[("falha de validação","lint")]*2)
        self.assertEqual((code,ex.call_count),(2,2))

    def test_authentication(self):
        with self.assertRaisesRegex(ValueError,"ChatGPT"): self.route(auth=False)

    def test_quota(self):
        code,ex,_,_=self.route(executed=False)
        self.assertEqual((code,ex.call_count),(2,1))

    def test_infrastructure(self):
        with patch("validator.run",return_value=SimpleNamespace(returncode=1,stderr="sandbox unavailable",stdout="")):
            self.assertEqual(validate("codex",[("test",[])],10),("infraestrutura","test"))
