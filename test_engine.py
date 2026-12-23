"""
Pruebas del motor predictivo y del mailer. Ejecutar:  python -m unittest test_engine -v
No envía correos reales ni toca data/contacts.csv ni data/email_log.jsonl (usa carpeta temporal).
"""
import copy
import os
import tempfile
import unittest
from unittest import mock

import csv
import churn
import mailer
import predictor
import processor
import country_summary
import boosting
import json
import preview
import retention
import tempfile
import unittest.mock
import countries
import snapshots


def make_aff(i, name='Ana Pérez', p3=60, vp=120, **kw):
    a = {
        'id': str(i), 'name': name, 'rankId': 'builder', 'highestRank': 'builder', 'vp': vp,
        'targetRank': 'Constructor Élite', 'enrollerId': '999', 'enrollerName': 'Líder Uno',
        'advancementEval': {'status': 'onTrack', 'currentRank': 'Constructor', 'targetRank': 'Constructor Élite',
                            'progress': 70, 'missingRequirements': ['Faltan 300 LP en 3 niveles']},
        'forecast': {'eligible': True, 'probability': {'1': 30, '3': p3, '6': 80}, 'etaLabel': 'En ~2 meses',
                     'requirements': [{'key': 'lp3', 'label': 'LP 3 niveles', 'current': 700, 'required': 1000,
                                       'gap': 300, 'met': False, 'monthsNeeded': 2.1, 'complexity': 3}],
                     'bottleneck': {'label': 'LP 3 niveles'}},
        'history': [{'vp': 120}],
        'builderBonus': {},
    }
    a.update(kw)
    return a


class FakeSMTP:
    sent = []

    def send_message(self, msg):
        FakeSMTP.sent.append(msg)

    def quit(self):
        pass


class MailerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        d = self.tmp.name
        self._orig = (mailer.CONTACTS_FILE, mailer.LOG_FILE, mailer.DATA_DIR)
        mailer.CONTACTS_FILE = os.path.join(d, 'contacts.csv')
        mailer.LOG_FILE = os.path.join(d, 'log.jsonl')
        mailer.DATA_DIR = d
        FakeSMTP.sent = []
        self.cfg = copy.deepcopy(mailer.DEFAULT_CONFIG)
        self.cfg['from']['email'] = 'equipo@ejemplo.co'
        self.cfg['limits']['secondsBetween'] = 0
        self.ds = {'affiliates': [make_aff(1), make_aff(2, 'Bob'), make_aff(3, 'Cleo'), make_aff(4, 'Low', p3=10)]}
        mailer.import_contacts_csv('id,email,optout\n1,ana@ejemplo.co,\n2,bob@ejemplo.co,1\n4,low@ejemplo.co,\n')

    def tearDown(self):
        mailer.CONTACTS_FILE, mailer.LOG_FILE, mailer.DATA_DIR = self._orig
        self.tmp.cleanup()

    def test_plan_skips(self):
        plan = mailer.build_plan('avance', dataset=self.ds, cfg=self.cfg)
        by = {p['id']: p['skip'] for p in plan}
        self.assertEqual(by, {'1': None, '2': 'baja', '3': 'sin_email'})  # '4' no entra: prob < 40

    def test_dry_run_never_sends(self):
        r = mailer.send_campaign('avance', live=False, cfg=self.cfg, dataset=self.ds, smtp_factory=lambda c: FakeSMTP(), sleep=lambda s: None)
        self.assertEqual((r['dryRun'], r['sent']), (1, 0))
        self.assertEqual(FakeSMTP.sent, [])

    def test_live_blocked_by_config(self):
        with self.assertRaises(PermissionError):
            mailer.send_campaign('avance', live=True, cfg=self.cfg, dataset=self.ds, smtp_factory=lambda c: FakeSMTP())

    def test_live_send_and_cooldown(self):
        self.cfg['liveSendEnabled'] = True
        r = mailer.send_campaign('avance', live=True, cfg=self.cfg, dataset=self.ds, smtp_factory=lambda c: FakeSMTP(), sleep=lambda s: None)
        self.assertEqual(r['sent'], 1)
        self.assertEqual(FakeSMTP.sent[0]['To'], 'ana@ejemplo.co')
        self.assertIn('List-Unsubscribe', FakeSMTP.sent[0])
        r2 = mailer.send_campaign('avance', live=True, cfg=self.cfg, dataset=self.ds, smtp_factory=lambda c: FakeSMTP(), sleep=lambda s: None)
        self.assertEqual(r2['sent'], 0)  # cooldown de 7 días
        self.assertEqual(len(FakeSMTP.sent), 1)

    def test_dry_run_does_not_trigger_cooldown(self):
        mailer.send_campaign('avance', live=False, cfg=self.cfg, dataset=self.ds)
        plan = mailer.build_plan('avance', dataset=self.ds, cfg=self.cfg)
        self.assertIsNone([p for p in plan if p['id'] == '1'][0]['skip'])

    def test_html_is_escaped(self):
        a = make_aff(9, '<script>alert(1)</script> X')
        a['enrollerName'] = '"><img src=x onerror=1>'
        _s, html_body, _t = mailer.build_message('avance', a, self.cfg)
        self.assertNotIn('<script>', html_body)
        self.assertNotIn('<img src=x', html_body)

    def test_probability_hidden_by_default(self):
        _s, html_body, _t = mailer.build_message('avance', make_aff(1, p3=63), self.cfg)
        self.assertNotIn('63%', html_body)

    def test_invalid_contacts_rejected(self):
        res = mailer.import_contacts_csv('id,email\n7,no-es-un-correo\n8,ok@ejemplo.co\n')
        self.assertEqual(res['invalid'], 1)

    def test_save_config_never_stores_password(self):
        saved = mailer.CONFIG_FILE
        mailer.CONFIG_FILE = os.path.join(self.tmp.name, 'cfg.json')
        try:
            out = mailer.save_config({'smtp': {'host': 'h', 'port': '465', 'security': 'ssl', 'password': 'secreto'}})
            self.assertNotIn('password', out['smtp'])
            self.assertEqual(out['smtp']['port'], 465)
        finally:
            mailer.CONFIG_FILE = saved

    def test_digest_groups_by_enroller(self):
        mailer.import_contacts_csv('id,email\n999,lider@ejemplo.co\n')
        plan = mailer.build_plan('digest_matriculador', dataset=self.ds, cfg=self.cfg)
        self.assertEqual(len(plan), 1)
        self.assertIsNone(plan[0]['skip'])
        subj, _h, _t = mailer.build_message('digest_matriculador', {}, self.cfg, plan[0]['_item']['ctx'])
        self.assertIn('afiliado', subj)


class PredictorTests(unittest.TestCase):
    def test_volume_probability_monotonic_in_gap(self):
        series = [500, 600, 700, 800]
        near = predictor.p_volume(800, 900, series, 2)
        far = predictor.p_volume(800, 3000, series, 2)
        self.assertGreater(near, far)

    def test_met_requirement_holds(self):
        self.assertEqual(predictor.p_volume(1000, 900, [900, 950, 1000], 0), 1.0)

    def test_p_count_bounds(self):
        self.assertEqual(predictor.p_count(3, 3, 0.4, 1, 0.95), 0.95)
        self.assertEqual(predictor.p_count(0, 2, 0.4, 0, 0.95), 0.0)
        self.assertTrue(0 < predictor.p_count(0, 2, 0.4, 6, 0.95) < 1)

    def test_interp_curve_monotone(self):
        c = predictor.interp_curve(0.05, 0.2, 0.3)
        self.assertTrue(all(c[i] <= c[i + 1] + 1e-12 for i in range(len(c) - 1)))
        self.assertLessEqual(max(c), 0.99)

    def test_legs_key_fixed(self):
        import processor
        self.assertEqual(processor.count_legs_for_rank({'builder_elite': 2, 'diamond': 1}, 'builder_elite'), 3)

    def test_isotonic_non_decreasing(self):
        curve = predictor.fit_isotonic([0.1, 0.2, 0.3, 0.4], [1, 0, 0, 1])
        ys = [y for _x, y in curve]
        self.assertEqual(ys, sorted(ys))


TARGET_HEADER = ('Print;View;Drill;DistId;EnglishName;Name;IntlName;RankDescription;LastPARDescription;HighRankID;'
                 'HighRankDescription;LP;AccumulatedPGLP;PCLP;FrontLineEnrolled;TotalEnrolled;Lvl3GLP;OrgLP;'
                 'BuildEliteLegs;DiamLegs;DiamEliteLegs;PresLegs;BronzeLegs;BronzeEliteLegs;SilverLegs;SilverEliteLegs;'
                 'GoldLegs;GoldEliteLegs;PlatLegs;PlatEliteLegs;Lvl;BillCountry;BillState;LastUpdated;Path;MobilePhone;'
                 'IntlID;G4LDPID').split(';')


def write_target(path, people):
    with open(path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow(TARGET_HEADER)
        for p in people:
            row = {h: '' for h in TARGET_HEADER}
            row.update({'DistId': p['id'], 'EnglishName': p['name'], 'RankDescription': p['rank'],
                        'HighRankDescription': p['high'], 'LP': p['vp'], 'Lvl3GLP': p['lp3'], 'OrgLP': p['ov'],
                        'FrontLineEnrolled': p['front'], 'TotalEnrolled': p['tot'], 'LastUpdated': '11/30/2026',
                        'BuildEliteLegs': p.get('be', 0), 'MobilePhone': p.get('phone', ''), 'BillCountry': 'COLOMBIA'})
            w.writerow([row[h] for h in TARGET_HEADER])


def write_dp(path, people):
    """Distributor Performance: 12 meses, columnas por posición (VP 23-34, LP3 35-46, OV 47-58, PAR 59-70)."""
    with open(path, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow(['', '', '', '', 'Distributor Performance'])
        head = [''] * 75
        head[0] = 'Distid'
        for i in range(12):
            m, y = 10 - i, 2026
            while m <= 0:
                m += 12
                y -= 1
            for base in (23, 35, 47, 59):
                head[base + i] = f'{m}/1/{y}'
        w.writerow(head)
        for p in people:
            row = [''] * 75
            row[0], row[2], row[7], row[10] = p['id'], p['name'], p.get('dept', 'BOG'), p['high']
            for i in range(12):
                row[23 + i] = p['vp'][i]
                row[35 + i] = p['lp3'][i]
                row[47 + i] = p['ov'][i]
                row[59 + i] = p['par'][i]
            row[71], row[72], row[73], row[74] = '900', 'Lider Uno', '900', 'Lider Uno'
            w.writerow(row)


class PipelineTests(unittest.TestCase):
    """Importación completa con archivos sintéticos (no toca data/dataset.json real)."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        d = self.tmp.name
        env = mock.patch.dict(os.environ, {'FOURLIFE_DATA_DIR': d})        # sin esto, el caché de prueba caía en data/
        env.start()
        self.addCleanup(env.stop)
        self._orig = (processor.OUTPUT_FILE, snapshots.SNAP_DIR)
        processor.OUTPUT_FILE = os.path.join(d, 'dataset.json')
        snapshots.SNAP_DIR = os.path.join(d, 'snapshots')
        grow = [1000 + 150 * i for i in range(12)][::-1]  # más reciente primero
        self.target = os.path.join(d, 'Target Report.csv')
        self.dp = os.path.join(d, 'Distributor Performance.csv')
        write_target(self.target, [
            {'id': '1001', 'name': 'Ana Constructora', 'rank': 'Builder Elite', 'high': 'Builder Elite', 'vp': 150,
             'lp3': 3000, 'ov': 3500, 'front': 3, 'tot': 6},
            {'id': '1002', 'name': 'Beto Elite', 'rank': 'Diamond', 'high': 'Diamond', 'vp': 120, 'lp3': 5200,
             'ov': 6000, 'front': 3, 'tot': 6, 'be': 2, 'phone': '+573001112233'},
        ])
        write_dp(self.dp, [
            {'id': '1001', 'name': 'Ana Constructora', 'high': 'Builder Elite', 'vp': [150] + [120] * 11, 'lp3': grow,
             'ov': grow, 'par': ['Builder Elite'] * 12},
            {'id': '1002', 'name': 'Beto Elite', 'high': 'Diamond', 'vp': [120] * 12, 'lp3': [5200] * 12,
             'ov': [6000] * 12, 'par': ['Diamond'] * 12},
            {'id': '1003', 'name': 'Cliente Pref', 'high': 'Affiliate', 'vp': [100] * 12, 'lp3': [0] * 12,
             'ov': [0] * 12, 'par': ['Preferred Customer'] * 12},
        ])

    def tearDown(self):
        processor.OUTPUT_FILE, snapshots.SNAP_DIR = self._orig
        self.tmp.cleanup()

    def run_it(self):
        import contextlib
        import io
        with contextlib.redirect_stdout(io.StringIO()):
            return processor.run_integration(self.target, self.dp)

    def test_end_to_end(self):
        payload = self.run_it()
        self.assertTrue(os.path.exists(processor.OUTPUT_FILE))
        self.assertTrue(os.path.exists(processor.OUTPUT_FILE + '.gz'))
        self.assertEqual(payload['activeMonth'], '2026-11')
        by = {a['id']: a for a in payload['affiliates']}
        self.assertTrue(by['1001']['forecast']['eligible'])
        self.assertEqual(len(by['1001']['history']), 12)  # los 12 meses, no 6
        self.assertEqual(by['1002']['phone'], '+573001112233')

    def test_preferred_customer_excluded(self):
        payload = self.run_it()
        pc = [a for a in payload['affiliates'] if a['id'] == '1003']
        for a in pc:
            self.assertFalse(a['forecast']['eligible'])
            self.assertFalse(a['isPotentialAdvancement'])

    def test_builder_elite_legs_counted(self):
        # Diamante Élite exige 2 piernas Constructor Élite: Beto tiene 2 en las columnas del reporte
        self.assertEqual(processor.paper_rank_order({'vp': 120, 'enrolled': 6, 'frontlineEnrolled': 3, 'lp3': 5200,
                                                      'ov': 6000, 'legsByRank': {'builder_elite': 2}}), 5)
        # ...y las piernas no pueden superar a los frontales
        self.assertEqual(processor.paper_rank_order({'vp': 120, 'enrolled': 6, 'frontlineEnrolled': 3, 'lp3': 5200,
                                                      'ov': 6000, 'legsByRank': {'builder_elite': 9}}), 5)
        self.assertEqual(processor.paper_rank_order({'vp': 120, 'enrolled': 6, 'frontlineEnrolled': 1, 'lp3': 5200,
                                                      'ov': 6000, 'legsByRank': {'builder_elite': 9}}), 1)  # solo Asociado

    def test_paper_ready_but_not_promoted_is_flagged(self):
        # Beto cumple todo en papel para Diamante Élite pero el reporte lo muestra en Diamante:
        # NO debe aparecer como "100% listo"; hay un requisito oculto (piernas independientes)
        payload = self.run_it()
        b = {a['id']: a for a in payload['affiliates']}['1002']
        self.assertEqual(b['targetRankId'], 'diamond_elite')
        self.assertTrue(b['advancementEval']['hiddenGap'])
        self.assertFalse(b['advancementEval']['isReady'])
        self.assertLess(b['advancementEval']['progress'], 100)
        legs = [r for r in b['forecast']['requirements'] if r['key'] == 'legs']
        self.assertTrue(legs and not legs[0]['met'] and legs[0]['gap'] >= 1)
        self.assertIn('consistency', payload['forecastModel'])

    def test_snapshot_saved_and_accuracy_after_next_month(self):
        self.run_it()
        self.assertTrue(os.path.exists(os.path.join(snapshots.SNAP_DIR, '2026-11.json')))
        aff = [{'id': '1001', 'rankId': 'diamond', 'highestRank': 'diamond'},
               {'id': '1002', 'rankId': 'diamond', 'highestRank': 'diamond'}]
        acc = snapshots.evaluate_accuracy('2026-12', aff, processor.RANK_BY_ID)
        self.assertTrue(acc['available'])
        self.assertEqual(acc['n'], 2)
        self.assertEqual(acc['advanced'], 1)  # solo Ana superó su pico previo (Builder Elite)
        self.assertTrue(os.path.exists(os.path.join(snapshots.SNAP_DIR, 'accuracy_log.json')))
        self.assertEqual(len(acc['historyLog']), 1)
        self.assertEqual(acc['historyLog'][0]['evaluatedMonth'], '2026-12')
        self.assertEqual(acc['historyLog'][0]['advanced'], 1)

    def test_accuracy_unavailable_with_single_snapshot(self):
        self.run_it()
        acc = snapshots.evaluate_accuracy('2026-11', [], processor.RANK_BY_ID)
        self.assertFalse(acc['available'])


class RetentionTests(unittest.TestCase):
    def test_vp_pair_for_non_target_uses_history(self):
        a = {'inTargetReport': False, 'vp': 50, 'history': [{'vp': 60}, {'vp': 140}]}
        self.assertEqual(mailer.vp_pair(a), (140, 60))
        b = {'inTargetReport': True, 'vp': 60, 'history': [{'vp': 140}]}
        self.assertEqual(mailer.vp_pair(b), (140, 60))

    def test_retention_segment_detects_drop_for_non_target(self):
        a = {'id': '1', 'rankId': 'builder', 'inTargetReport': False, 'vp': 60, 'history': [{'vp': 60}, {'vp': 140}]}
        ok = {'id': '2', 'rankId': 'builder', 'inTargetReport': False, 'vp': 130, 'history': [{'vp': 130}, {'vp': 140}]}
        seg = mailer.select_segment('retencion', [a, ok], mailer.DEFAULT_CONFIG)
        self.assertEqual([x['id'] for x in seg], ['1'])


class ChurnAndUploadTests(unittest.TestCase):
    def _rec(self, vps):
        # history viene del mas reciente al mas antiguo
        return {'history': [{'vp': v, 'lp3': 0.0, 'ov': 0.0, 'paidRank': 'associate'} for v in reversed(vps)]}

    def test_features_use_only_past_months(self):
        x = churn.features([120, 130, 140], [0, 0, 0], [0, 0, 0], 2)
        self.assertEqual(len(x), len(churn.FEATURE_NAMES))
        self.assertEqual(x[0], 3.0)           # racha activa
        x2 = churn.features([120, 130, 90], [0, 0, 0], [0, 0, 0], 2)
        self.assertEqual(x2[0], 0.0)          # el último mes quedó bajo 100

    def test_churn_model_learns_and_flags_unstable_affiliates(self):
        import random
        random.seed(3)
        hist = {}
        for i in range(600):
            stable = i % 2 == 0
            vps = [random.choice([150, 160, 170]) if stable else random.choice([0, 100, 0, 120]) for _ in range(12)]
            hist[str(i)] = self._rec(vps)
        res = churn.run_churn_backtest(hist, processor.RANK_BY_ID)
        self.assertIsNotNone(res['model'])
        self.assertGreater(res['metrics']['auc'], 0.6)
        low = churn.predict_churn(res['model'], self._rec([160] * 12), 1)
        high = churn.predict_churn(res['model'], self._rec([0, 120, 0, 0, 100, 0, 0, 120, 0, 0, 0, 100]), 1)
        self.assertLess(low['risk'], high['risk'])

    def test_churn_none_for_inactive_last_month(self):
        res = churn.run_churn_backtest({str(i): self._rec([150] * 12) for i in range(20)}, processor.RANK_BY_ID)
        self.assertIsNone(churn.predict_churn(res.get('model') or {'w': [0], 'mu': [], 'sd': []}, self._rec([150, 150, 150, 40]), 1))

    def test_classify_upload(self):
        import server
        self.assertEqual(server.classify_report('Target_ReportNOV.csv', b''), 'target')
        self.assertEqual(server.classify_report('Who is Close.xlsx', b''), 'target')
        self.assertEqual(server.classify_report('Distributor_PerformanceDIC.csv', b''), 'dp')
        self.assertEqual(server.classify_report('export.csv', b'Print;View;Drill;DistId;FrontLineEnrolled'), 'target')
        self.assertIsNone(server.classify_report('notas.csv', b'a;b;c'))


class CurrentRankTests(unittest.TestCase):
    def test_current_rank_is_performance_highrank(self):
        # Target dice "Asociado" hoy y HighRank Diamante, pero el Performance manda: Constructor Élite
        a = {'rankId': 'associate', 'highestRank': 'diamond'}
        self.assertEqual(processor.assign_current_rank(a, 'builder_elite'), 'builder_elite')
        self.assertEqual(a['rankId'], 'builder_elite')
        self.assertEqual(a['highestRank'], 'builder_elite')
        self.assertEqual(a['qualifyingRankId'], 'associate')   # con qué califica hoy (solo para recalificar)

    def test_fallback_when_performance_has_no_highrank(self):
        a = {'rankId': 'builder', 'highestRank': 'diamond'}
        self.assertEqual(processor.assign_current_rank(a, 'affiliate'), 'diamond')
        b = {'rankId': 'preferred_customer', 'highestRank': 'affiliate'}
        self.assertEqual(processor.assign_current_rank(b, None), 'preferred_customer')



class AdvancesAndCurrentMonthTests(unittest.TestCase):
    MONTHS = ['2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06']   # reciente -> antiguo

    def _rec(self, high, paid, dates=None):
        hist = [{'month': m, 'vp': 150.0, 'lp3': 0, 'ov': 0, 'paidRank': p} for m, p in zip(self.MONTHS, paid)]
        return {'id': 'x', 'highestRank': high, 'history': hist, 'rankDates': dates or {}, 'department': 'X'}

    def test_requalification_is_not_an_advance(self):
        # Fue Constructor Elite antes de la ventana: volver a pagarlo NO es un avance nuevo
        rec = self._rec('builder_elite', ['builder_elite', 'builder_elite', 'builder_elite', 'builder', 'associate', 'associate'])
        # cronologico: associate, associate, builder, builder_elite... base = primeros 3 meses (max builder)
        net = processor.compute_network_analytics({'x': rec}, self.MONTHS)
        self.assertEqual(net['advances'][3], 1)   # BE supera la base (builder) en pos 3 -> primer pago en ventana
        net2 = processor.compute_network_analytics({'x': self._rec('builder_elite', ['builder', 'builder_elite', 'builder', 'builder_elite', 'builder', 'builder_elite'])}, self.MONTHS)
        self.assertEqual(sum(net2['advances']), 0)   # alterna: ya estaba en la base, no hay avance

    def test_diamond_plus_uses_official_dates(self):
        rec = self._rec('diamond_elite', ['diamond'] * 6, {'diamond': '2020-01', 'diamond_elite': '2026-08'})
        net = processor.compute_network_analytics({'x': rec}, self.MONTHS)
        self.assertEqual(sum(net['advances']), 1)
        self.assertEqual(net['advances'][net['months'].index('2026-08')], 1)

    def test_current_month_from_target(self):
        tgt = [{'id': 'x', 'vp': 120.0, 'rankId': 'diamond', 'highestRank': 'diamond', 'advancedThisMonth': True, 'name': 'X'},
               {'id': 'y', 'vp': 20.0, 'rankId': 'builder', 'highestRank': 'builder', 'name': 'Y'}]
        dp = {'x': self._rec('diamond', ['diamond'] * 6), 'y': self._rec('builder', ['builder'] * 6)}
        cur = processor.compute_current_month(tgt, dp, self.MONTHS, '2026-12')
        self.assertEqual(cur['month'], '2026-12')
        self.assertEqual(cur['source'], 'target')
        self.assertEqual(cur['activeNow'], 1)
        self.assertEqual(cur['sameGroupActiveLastClosed'], 2)
        self.assertEqual(len(cur['advancedThisMonth']), 1)


class AuthTests(unittest.TestCase):
    """Login con Google: verificación RS256, sesión firmada y lista de autorizados (sin red)."""
    @classmethod
    def setUpClass(cls):
        import random, hashlib, base64, json, tempfile, os
        import auth
        cls.auth = auth
        rnd = random.Random(7)

        def is_prime(n):
            if n < 2:
                return False
            for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29):
                if n % p == 0:
                    return n == p
            d, r = n - 1, 0
            while d % 2 == 0:
                d //= 2; r += 1
            for _ in range(12):
                a = rnd.randrange(2, n - 2)
                x = pow(a, d, n)
                if x in (1, n - 1):
                    continue
                for _ in range(r - 1):
                    x = pow(x, 2, n)
                    if x == n - 1:
                        break
                else:
                    return False
            return True

        def prime(bits):
            while True:
                c = rnd.getrandbits(bits) | (1 << (bits - 1)) | 1
                if is_prime(c):
                    return c
        p, q = prime(512), prime(512)
        cls.n, cls.e = p * q, 65537
        cls.d = pow(cls.e, -1, (p - 1) * (q - 1))
        cls.b64 = staticmethod(lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode())
        cls.json = json
        cls.hashlib = hashlib
        jwk = {'kid': 'k1', 'kty': 'RSA', 'n': cls.b64(cls.n.to_bytes(128, 'big')), 'e': cls.b64(cls.e.to_bytes(3, 'big'))}
        auth.JWKS_PROVIDER = lambda: {'keys': [jwk]}
        os.environ['GOOGLE_CLIENT_ID'] = 'test-client'
        os.environ.pop('FOURLIFE_AUTH', None)
        cls.tmp = tempfile.mkdtemp()
        auth.DATA_DIR = cls.tmp
        auth.USERS_FILE = os.path.join(cls.tmp, 'users.json')
        auth.SECRET_FILE = os.path.join(cls.tmp, 'secret')
        auth.AUDIT_FILE = os.path.join(cls.tmp, 'audit.log')

    @classmethod
    def tearDownClass(cls):
        import os
        cls.auth.JWKS_PROVIDER = None
        os.environ.pop('GOOGLE_CLIENT_ID', None)
        os.environ.pop('ADMIN_EMAILS', None)

    def _token(self, **over):
        import time
        now = int(time.time())
        claims = {'iss': 'https://accounts.google.com', 'aud': 'test-client', 'exp': now + 600, 'iat': now,
                  'email': 'ana@gmail.com', 'email_verified': True, 'name': 'Ana'}
        claims.update(over.pop('claims', {}))
        header = {'alg': over.pop('alg', 'RS256'), 'kid': over.pop('kid', 'k1')}
        h = self.b64(self.json.dumps(header).encode()); b = self.b64(self.json.dumps(claims).encode())
        si = (h + '.' + b).encode()
        k = 128
        t = self.auth._SHA256_PREFIX + self.hashlib.sha256(si).digest()
        em = b'\x00\x01' + b'\xff' * (k - len(t) - 3) + b'\x00' + t
        sig = pow(int.from_bytes(em, 'big'), self.d, self.n).to_bytes(k, 'big')
        return h + '.' + b + '.' + self.b64(sig)

    def test_valid_token(self):
        c = self.auth.verify_google_id_token(self._token())
        self.assertEqual(c['email'], 'ana@gmail.com')

    def test_rejects_bad_tokens(self):
        bad = [self._token(claims={'aud': 'otra-app'}), self._token(claims={'exp': 1}),
               self._token(claims={'iss': 'https://evil.com'}), self._token(claims={'email_verified': False}),
               self._token(kid='zzz'), self._token(alg='none')]
        t = self._token()
        h, b, sg = t.split('.')
        forged = self.b64(self.json.dumps({'iss': 'accounts.google.com', 'aud': 'test-client', 'exp': 9999999999, 'iat': 1,
                                           'email': 'jefe@gmail.com', 'email_verified': True}).encode())
        bad.append(h + '.' + forged + '.' + sg)           # payload cambiado, firma vieja
        bad.append('abc.def')
        for tok in bad:
            with self.assertRaises(self.auth.AuthError, msg=tok[:30]):
                self.auth.verify_google_id_token(tok)

    def test_allowlist_session_and_revocation(self):
        import os
        os.environ['ADMIN_EMAILS'] = 'jefe@gmail.com'
        a = self.auth
        self.assertIsNone(a.role_of('ana@gmail.com'))
        a.set_user('Ana@Gmail.com', 'viewer', 'jefe@gmail.com')
        self.assertEqual(a.role_of('ana@gmail.com'), 'viewer')
        self.assertEqual(a.role_of('jefe@gmail.com'), 'admin')
        ck = a.make_session('ana@gmail.com', 'Ana')
        self.assertEqual(a.read_session(ck)['role'], 'viewer')
        self.assertIsNone(a.read_session(ck[:-3] + 'abc'))          # firma alterada
        self.assertIsNone(a.read_session(ck, now=10 ** 11))         # expirada
        a.remove_user('ana@gmail.com', 'jefe@gmail.com')
        self.assertIsNone(a.read_session(ck))                       # quitada de la lista = sin acceso
        with self.assertRaises(ValueError):
            a.set_user('jefe@gmail.com', 'viewer', 'x')              # el admin de entorno no se edita
        with self.assertRaises(ValueError):
            a.set_user('no-es-correo', 'viewer', 'x')

    def test_rate_limiter(self):
        rl = self.auth.RateLimiter(3, 60)
        self.assertTrue(all(rl.allow('ip', now=100 + i) for i in range(3)))
        self.assertFalse(rl.allow('ip', now=104))
        self.assertTrue(rl.allow('ip', now=200))

    def test_static_policy_blocks_sensitive_files(self):
        import server
        H = server.IntelligenceHubHandler
        pol = lambda p: H._static_policy(H, p)
        self.assertEqual(pol('/'), 'public')
        self.assertEqual(pol('/js/app.js'), 'public')
        self.assertEqual(pol('/data/dataset.json'), 'auth')
        for p in ('/server.py', '/auth.py', '/config/email_config.json', '/import/Target_ReportDIC.csv',
                  '/data/uploads/x.csv', '/data/allowed_users.json', '/data/.session_secret', '/data/audit.log',
                  '/js/../server.py', '/%2e%2e/server.py', '/data/snapshots/2026-12.json'):
            self.assertEqual(pol(p), 'deny', p)


class StorageTests(unittest.TestCase):
    """Persistencia en MongoDB (mongomock): usuarios, auditoría, dataset troceado, snapshots y subida por partes."""
    def setUp(self):
        import mongomock, storage, tempfile
        self.storage = storage
        storage.set_database(mongomock.MongoClient()['t'])
        self.tmp = tempfile.mkdtemp()

    def tearDown(self):
        self.storage.set_database(None)

    def test_users_and_audit_through_auth(self):
        import auth, os
        os.environ['ADMIN_EMAILS'] = 'jefe@gmail.com'
        try:
            auth.set_user('ana@gmail.com', 'viewer', 'jefe@gmail.com')
            self.assertEqual(auth.role_of('ana@gmail.com'), 'viewer')
            self.assertEqual({u['email'] for u in auth.list_users()}, {'jefe@gmail.com', 'ana@gmail.com'})
            auth.remove_user('ana@gmail.com', 'jefe@gmail.com')
            self.assertIsNone(auth.role_of('ana@gmail.com'))
            auth.audit('login', email='jefe@gmail.com')
            self.assertEqual(auth.read_audit(5)[0]['event'], 'login')
        finally:
            os.environ.pop('ADMIN_EMAILS', None)

    def test_dataset_roundtrip_chunked_and_replaced(self):
        import os, json, gzip
        raw = os.urandom(7 * 1024 * 1024)                      # incompresible -> varios trozos
        v1 = self.storage.dataset_put(raw, {'activeMonth': '2026-12'})
        self.assertGreater(self.storage.dataset_meta()['chunks'], 1)
        self.assertEqual(gzip.decompress(self.storage.dataset_gz()), raw)
        n1 = self.storage.db().blobs.count_documents({})
        import time; time.sleep(0.01)
        self.storage.dataset_put(b'{"a":1}', {'activeMonth': '2027-01'})
        self.assertEqual(self.storage.dataset_meta()['activeMonth'], '2027-01')
        self.assertEqual(json.loads(gzip.decompress(self.storage.dataset_gz())), {'a': 1})
        self.assertEqual(self.storage.db().blobs.count_documents({}), 1)     # la versión vieja se borró

    def test_snapshots_roundtrip(self):
        import os
        d1, d2 = os.path.join(self.tmp, 'a'), os.path.join(self.tmp, 'b')
        os.makedirs(d1)
        open(os.path.join(d1, '2026-11.json'), 'w').write('{"x":1}')
        self.assertEqual(self.storage.snapshots_up(d1), 1)
        self.assertEqual(self.storage.snapshots_down(d2), 1)
        self.assertEqual(open(os.path.join(d2, '2026-11.json')).read(), '{"x":1}')

    def test_chunked_upload(self):
        import os
        data = os.urandom(8 * 1024 * 1024 + 123)
        parts = [data[i:i + 3_500_000] for i in range(0, len(data), 3_500_000)]
        self.storage.upload_start('Target_Report.csv', 'target', len(parts), len(data))
        for i, p in enumerate(parts[:-1]):
            r = self.storage.upload_part('Target_Report.csv', i, p)
            self.assertFalse(r['complete'])
        self.assertEqual(self.storage.uploads_complete(), [])            # incompleto no cuenta
        r = self.storage.upload_part('Target_Report.csv', len(parts) - 1, parts[-1])
        self.assertTrue(r['complete'])
        out = self.storage.uploads_materialize(self.tmp)
        self.assertEqual(open(out['Target_Report.csv'], 'rb').read(), data)
        with self.assertRaises(ValueError):
            self.storage.upload_part('Target_Report.csv', 99, b'x')
        self.storage.uploads_clear()
        self.assertEqual(self.storage.uploads_complete(), [])
        self.assertEqual(self.storage.db().blobs.count_documents({}), 0)

    def test_data_dir_on_vercel(self):
        import os
        os.environ['VERCEL'] = '1'
        try:
            self.assertEqual(self.storage.data_dir(), '/tmp/4life')
        finally:
            os.environ.pop('VERCEL', None)

    def test_session_secret_required_without_disk(self):
        import auth, os
        os.environ.pop('FOURLIFE_SESSION_SECRET', None)
        with self.assertRaises(RuntimeError):
            auth._secret()


class MultiRankAdvancementTests(unittest.TestCase):
    """Soporte de avances de 2 o más rangos (salto directo o volumen cumplido para rango superior)."""

    def test_live_multi_rank_jump_detected(self):
        # HighRank=Asociado(1), califica en tiempo real como Constructor Élite(3) -> salto +2
        aff = {
            'id': 'm1', 'name': 'Salto En Vivo', 'rankId': 'associate', 'highestRank': 'associate',
            'qualifyingRankId': 'builder_elite', 'inTargetReport': True,
            'vp': 150, 'lp3': 1200, 'ov': 1200, 'enrolled': 3, 'frontlineEnrolled': 3, 'legsByRank': {}
        }
        ev = processor.evaluate_affiliate_advancement(aff)
        self.assertEqual(ev['targetRankId'], 'builder_elite')
        self.assertEqual(ev['ranksAhead'], 2)
        self.assertTrue(ev['isReady'])
        self.assertEqual(ev['status'], 'promoted')
        self.assertTrue(ev['isPotential'])

    def test_paper_multi_rank_jump_detected(self):
        # HighRank=Constructor(2), cumple en papel todos los requisitos de Diamante(4) -> salto +2
        aff = {
            'id': 'm2', 'name': 'Salto Papel', 'rankId': 'builder', 'highestRank': 'builder',
            'qualifyingRankId': 'builder', 'inTargetReport': True,
            'vp': 150, 'lp3': 3500, 'ov': 4000, 'enrolled': 6, 'frontlineEnrolled': 3, 'legsByRank': {}
        }
        ev = processor.evaluate_affiliate_advancement(aff)
        self.assertEqual(ev['targetRankId'], 'diamond')
        self.assertEqual(ev['ranksAhead'], 2)
        self.assertTrue(ev['hiddenGap'])
        self.assertTrue(len(ev['multiRankTargets']) >= 2)
        ids = [m['rankId'] for m in ev['multiRankTargets']]
        self.assertIn('builder_elite', ids)
        self.assertIn('diamond', ids)

    def test_volume_funded_multi_rank_jump(self):
        # Asociado(1) con 2/3 inscritos pero LP3=1122 (cumple volumen de Constructor Élite +2)
        aff = {
            'id': 'm3', 'name': 'Gloria Volumen', 'rankId': 'associate', 'highestRank': 'associate',
            'qualifyingRankId': 'associate', 'inTargetReport': True,
            'vp': 212, 'lp3': 1122, 'ov': 1122, 'enrolled': 2, 'frontlineEnrolled': 2, 'legsByRank': {}
        }
        ev = processor.evaluate_affiliate_advancement(aff)
        self.assertEqual(ev['targetRankId'], 'builder_elite')
        self.assertEqual(ev['ranksAhead'], 2)
        self.assertTrue(ev['isPotential'])
        ids = [m['rankId'] for m in ev['multiRankTargets']]
        self.assertIn('builder', ids)
        self.assertIn('builder_elite', ids)
        # Con el progreso "justo" (penaliza el requisito mas debil) Diamante, con 2/6 inscritos, ya no se sugiere.
        self.assertNotIn('diamond', ids)

    def test_forecast_ladder_probability_non_increasing(self):
        import predictor
        aff = {'id': 'm5', 'name': 'Escalera', 'rankId': 'associate', 'highestRank': 'associate',
               'qualifyingRankId': 'associate', 'inTargetReport': True,
               'vp': 212, 'lp3': 1122, 'ov': 1122, 'enrolled': 2, 'frontlineEnrolled': 2, 'legsByRank': {}}
        ev = processor.evaluate_affiliate_advancement(aff)
        processor.attach_forecast(aff, ev, [], True, predictor.load_config(), {})
        ladder = aff['forecast']['ladder']
        self.assertTrue(2 <= len(ladder) <= 3)
        self.assertEqual([s['order'] for s in ladder], sorted(s['order'] for s in ladder))
        for hk in ('1', '3', '6'):
            vals = [s['probability'][hk] for s in ladder]
            self.assertEqual(vals, sorted(vals, reverse=True))

    def test_progress_penalizes_weakest_requirement(self):
        # Todo cumplido salvo piernas (0/2): antes ~80%, ahora debe quedar por debajo de "alto potencial" (70%).
        spec = processor.RANK_BY_ID['diamond_elite']
        aff = {'vp': 150, 'lp3': 5000, 'ov': 0, 'enrolled': 6, 'frontlineEnrolled': 3, 'legsByRank': {}}
        r = processor._eval_single_target(aff, spec, processor.RANK_BY_ID['diamond'], 4)
        self.assertLess(r['progress'], 70.0)
        full = dict(aff, legsByRank={'builder_elite': 2})
        self.assertEqual(processor._eval_single_target(full, spec, processor.RANK_BY_ID['diamond'], 4)['progress'], 100.0)

    def test_zero_enrollee_affiliate_does_not_skip_associate(self):
        # Afiliado(0) con 0 inscritos NO debe saltar a Constructor(2) solo porque Constructor tiene req_lvl3_glp=0
        aff = {
            'id': 'm4', 'name': 'Sin Inscritos', 'rankId': 'affiliate', 'highestRank': 'affiliate',
            'qualifyingRankId': 'affiliate', 'inTargetReport': True,
            'vp': 200, 'lp3': 200, 'ov': 200, 'enrolled': 0, 'frontlineEnrolled': 0, 'legsByRank': {}
        }
        ev = processor.evaluate_affiliate_advancement(aff)
        self.assertEqual(ev['targetRankId'], 'associate')
        self.assertEqual(ev['ranksAhead'], 1)

    def test_gold_prior_silver_elite_guard(self):
        # Plata(10) no debe saltar directo a Oro(12) sin haber alcanzado Plata Élite(11) antes
        aff = {
            'id': 'm5', 'name': 'Guarda Oro', 'rankId': 'silver', 'highestRank': 'silver',
            'qualifyingRankId': 'silver', 'inTargetReport': True,
            'vp': 200, 'lp3': 25000, 'ov': 300000, 'enrolled': 12, 'frontlineEnrolled': 6,
            'legsByRank': {'bronze': 3}
        }
        ev = processor.evaluate_affiliate_advancement(aff)
        self.assertEqual(ev['targetRankId'], 'silver_elite')
        self.assertEqual(ev['ranksAhead'], 1)


class VercelSetupTests(unittest.TestCase):
    def test_vercel_entrypoint_and_config(self):
        import json, server
        from api import index as vercel_index
        self.assertTrue(issubclass(vercel_index.handler, server.IntelligenceHubHandler))
        with open('vercel.json', 'r', encoding='utf-8') as f:
            cfg = json.load(f)
        self.assertIn('api/index.py', cfg.get('functions', {}))
        self.assertTrue(any((r.get('destination') or '').startswith('/api/index.py') for r in cfg.get('rewrites', [])))

        # Verificar que __path de Vercel restaura la ruta original y los parámetros
        fake = object.__new__(server.IntelligenceHubHandler)
        fake.path = '/api/index.py?__path=/api/auth/config'
        fake.headers = {}
        p = fake._normalize_vercel_path()
        self.assertEqual(p.path, '/api/auth/config')
        self.assertTrue(p.path in server.IntelligenceHubHandler.AUTH_OPEN_API)

        fake.path = '/api/index.py?__path=/api/upload&name=Target.xls.gz&idx=0'
        p2 = fake._normalize_vercel_path()
        self.assertEqual(p2.path, '/api/upload')
        self.assertIn('name=Target.xls.gz', p2.query)

        # Verificar que find_candidate_files detecta archivos subidos en MongoDB por su `kind` aunque el nombre no diga Target/Performance
        import tempfile, os, storage
        orig_u, orig_sig = server.UPLOADS_DIR, server._uploads_sig
        orig_enabled, orig_comp, orig_mat = storage.enabled, storage.uploads_complete, storage.uploads_materialize
        try:
            with tempfile.TemporaryDirectory() as tmp:
                server.UPLOADS_DIR = tmp
                server._uploads_sig = {}
                t_file = os.path.join(tmp, 'archivo_1.xls.gz')
                d_file = os.path.join(tmp, 'archivo_2.xlsb.gz')
                with open(t_file, 'wb') as ft:
                    ft.write(b't')
                with open(d_file, 'wb') as fd:
                    fd.write(b'd')
                storage.enabled = lambda: True
                storage.uploads_complete = lambda: [
                    {'name': 'archivo_1.xls.gz', 'kind': 'target', 'size': 1},
                    {'name': 'archivo_2.xlsb.gz', 'kind': 'dp', 'size': 1},
                ]
                storage.uploads_materialize = lambda d: None
                res = server.find_candidate_files()
                self.assertEqual(res['targetReport'], t_file)
                self.assertEqual(res['distributorPerformance'], d_file)
        finally:
            server.UPLOADS_DIR, server._uploads_sig = orig_u, orig_sig
            storage.enabled, storage.uploads_complete, storage.uploads_materialize = orig_enabled, orig_comp, orig_mat


class CompactDatasetAndGzTests(unittest.TestCase):
    def test_pack_hydrate_roundtrip_preserves_fields(self):
        payload = {
            'version': 6,
            'activeMonth': '2026-12',
            'monthsTracked': ['2026-11', '2026-10'],
            'stats': {'total': 3},
            'affiliates': [
                {
                    'id': '101', 'name': 'Ana Lider', 'phone': '300111',
                    'department': 'ANTIOQUIA', 'country': 'COLOMBIA',
                    'rankId': 'diamond', 'qualifyingRankId': 'diamond',
                    'lastPaidRank': 'builder_elite', 'highestRank': 'diamond',
                    'vp': 150.5, 'lp3': 5200, 'ov': 12400,
                    'enrolled': 6, 'frontlineEnrolled': 4, 'qualifiedLegs': 2,
                    'legsByRank': {'builder_elite': 2}, 'orgLevel': 1,
                    'active': True, 'inTargetReport': True, 'volumeMirrorsClosed': False,
                    'isPotentialAdvancement': True, 'advancedThisMonth': True,
                    'sponsorId': '10', 'enrollerId': '10', 'leaderId': '10',
                    'enrollerName': 'Raiz', 'leaderName': 'Raiz',
                    'status': 'potential', 'predictionScore': 82, 'ranksAhead': 1, 'ranksJumpedThisMonth': 1,
                    'history': [
                        {'month': '2026-11', 'vp': 120, 'lp3': 4100, 'ov': 9800, 'paidRank': 'builder_elite'},
                        {'month': '2026-10', 'vp': 0, 'lp3': 0, 'ov': 0, 'paidRank': 'affiliate'},
                    ],
                    'advancementEval': {'eligible': True, 'nextRankId': 'diamond_elite', 'compliancePct': 88},
                    'forecast': {'eligible': True, 'probability': 0.82},
                    'churn': {'risk': 0.05, 'level': 'asegurado'},
                    'builderBonus': {'eligible': True, 'tier': 2, 'bonusCOP': 480000},
                },
                {
                    'id': '102', 'name': 'Cliente Pref', 'phone': '',
                    'department': 'BOGOTA', 'country': 'COLOMBIA',
                    'rankId': 'preferred_customer', 'qualifyingRankId': 'preferred_customer',
                    'lastPaidRank': 'preferred_customer', 'highestRank': 'preferred_customer',
                    'vp': 0, 'lp3': 0, 'ov': 0, 'enrolled': 0, 'frontlineEnrolled': 0, 'qualifiedLegs': 0,
                    'legsByRank': {}, 'orgLevel': 0, 'active': False, 'inTargetReport': True,
                    'volumeMirrorsClosed': False, 'isPotentialAdvancement': False, 'advancedThisMonth': False,
                    'sponsorId': '101', 'enrollerId': '101', 'leaderId': '101',
                    'enrollerName': 'Ana Lider', 'leaderName': 'Ana Lider',
                    'status': 'not_applicable', 'predictionScore': 0, 'ranksAhead': 0, 'ranksJumpedThisMonth': 0,
                    'history': [],
                    'advancementEval': {'eligible': False, 'reason': 'Cliente Preferente sin rango de carrera',
                                        'nextRankId': None, 'isReady': False, 'isClose': False, 'compliancePct': 0},
                    'forecast': {'eligible': False, 'reason': 'Cliente Preferente'},
                    'builderBonus': {'eligible': False, 'tier': 0, 'bonusCOP': 0},
                },
            ],
        }
        packed = processor.pack_dataset(payload)
        self.assertEqual(packed['version'], 7)
        self.assertNotIn('affiliates', packed)
        self.assertEqual(len(packed['rows']), 2)

        hydrated = processor.hydrate_dataset(packed)
        self.assertEqual(len(hydrated['affiliates']), 2)
        a0, a1 = hydrated['affiliates']
        self.assertEqual(a0['id'], '101')
        self.assertEqual(a0['vp'], 150.5)
        self.assertEqual(a0['enrollerName'], 'Raiz')
        self.assertEqual(a0['legsByRank'], {'builder_elite': 2})
        self.assertEqual(a0['builderBonus']['bonusCOP'], 480000)
        self.assertEqual(len(a0['history']), 1)
        self.assertEqual(a1['forecast']['reason'], 'Cliente Preferente')
        self.assertFalse(a1['inTargetReport'] is False)

    def test_gz_upload_classification_and_parsing(self):
        import gzip, tempfile, os, server
        target_csv = (
            'Updated: 2026-12-10\n'
            'DistId,EnglishName,RankDescription,LastPARDescription,HighRankDescription,LP,Lvl3GLP,OrgLP,FrontLineEnrolled,TotalEnrolled\n'
            '5001,Carlos Test,Diamond,Diamond,Diamond,150,4000,9000,4,8\n'
        ).encode('utf-8')
        dp_hdr = [''] * 75
        dp_hdr[0], dp_hdr[2], dp_hdr[7], dp_hdr[10] = 'Distid', 'Name', 'Dept', 'HighRank'
        dp_hdr[23] = '12/01/2025'
        dp_hdr[71], dp_hdr[72], dp_hdr[73], dp_hdr[74] = 'Enroller', 'EnrollerName', 'Sponsor', 'SponsorName'
        dp_row = [''] * 75
        dp_row[0], dp_row[2], dp_row[7], dp_row[10] = '5001', 'Carlos Test', 'BOGOTA', 'Diamond'
        dp_row[23], dp_row[35], dp_row[47], dp_row[59] = '120', '3500', '8000', 'Diamond'
        dp_row[71], dp_row[72], dp_row[73], dp_row[74] = '1', 'Root', '1', 'Root'
        dp_csv = (
            'Distributor Performance\n'
            'Parameters: Jan 2026\n'
            + ','.join(dp_hdr) + '\n'
            + ','.join(dp_row) + '\n'
        ).encode('utf-8')
        gz_target = gzip.compress(target_csv)
        gz_dp = gzip.compress(dp_csv)
        self.assertEqual(server.classify_report('reporte_uno.csv.gz', gz_target[:8192]), 'target')
        self.assertEqual(server.classify_report('reporte_dos.csv.gz', gz_dp[:8192]), 'dp')

        with tempfile.TemporaryDirectory() as tmp:
            tp = os.path.join(tmp, 'target.csv.gz')
            dp = os.path.join(tmp, 'dp.csv.gz')
            with open(tp, 'wb') as f:
                f.write(gz_target)
            with open(dp, 'wb') as f:
                f.write(gz_dp)
            mk, t_affs = processor.process_target_report(tp)
            months, d_hist = processor.process_distributor_performance(dp)
            self.assertEqual(mk, '2026-12')
            self.assertEqual(len(t_affs), 1)
            self.assertEqual(t_affs[0]['id'], '5001')
            self.assertEqual(months[0], '2025-12')
            self.assertIn('5001', d_hist)


    def test_clean_num_us_and_eu_and_deep_csv_delimiter(self):
        self.assertAlmostEqual(processor.clean_num('1,234.56'), 1234.56)
        self.assertAlmostEqual(processor.clean_num('1.234,56'), 1234.56)
        import gzip, tempfile, os
        pad = '\n'.join(['Reporte 4Life'] * 12) + '\n'
        target_csv = (
            pad
            + 'Updated: 2026-12-10\n'
            + ';'.join(TARGET_HEADER) + '\n'
            + ';'.join(['' for _ in TARGET_HEADER])
        ).encode('utf-8')
        # Fila válida con ; después de 12 líneas sin separador
        row = {h: '' for h in TARGET_HEADER}
        row.update({'DistId': '777', 'EnglishName': 'Maria Semicolon', 'RankDescription': 'Diamond',
                    'HighRankDescription': 'Diamond', 'LP': '125', 'Lvl3GLP': '3500', 'OrgLP': '9000',
                    'FrontLineEnrolled': '4', 'TotalEnrolled': '8', 'LastUpdated': '12/15/2026'})
        csv_body = (pad + ';'.join(TARGET_HEADER) + '\n' + ';'.join(row[h] for h in TARGET_HEADER) + '\n').encode('utf-8')
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, 'deep.csv.gz')
            with open(p, 'wb') as f:
                f.write(gzip.compress(csv_body))
            mk, affs = processor.process_target_report(p)
            self.assertEqual(mk, '2026-12')
            self.assertEqual(len(affs), 1)
            self.assertEqual(affs[0]['id'], '777')

    def test_frozen_model_cache_skips_backtest_on_vercel(self):
        import json, tempfile, os, countries
        orig_cache = processor.MODEL_CACHE_PATH
        orig_bt = predictor.run_backtest
        orig_ch = churn.run_churn_backtest
        orig_vercel = os.environ.get('VERCEL')
        try:
            with tempfile.TemporaryDirectory() as tmp:
                cache_p = os.path.join(tmp, 'trained_models.json')
                with open(cache_p, 'w', encoding='utf-8') as f:
                    json.dump({'version': 1, 'countries': {'CO': {
                        'calib_curve': {'1': {'w': [0.0] * 12, 'mu': [0.0] * 11, 'sd': [1.0] * 11},
                                        '3': {'w': [0.0] * 12, 'mu': [0.0] * 11, 'sd': [1.0] * 11},
                                        '6': {'w': [0.0] * 12, 'mu': [0.0] * 11, 'sd': [1.0] * 11}},
                        'rank_stats': {},
                        'churn_res': {'metrics': {'auc': 0.8}, 'model': None},
                        'bt_metrics': {'note': 'cached'},
                    }}}, f)
                processor.MODEL_CACHE_PATH = cache_p
                os.environ['VERCEL'] = '1'
                countries.set_current('CO')
                called = {'bt': 0, 'ch': 0}
                def fail_bt(*a, **kw):
                    called['bt'] += 1
                    raise AssertionError('No debía ejecutar run_backtest')
                def fail_ch(*a, **kw):
                    called['ch'] += 1
                    raise AssertionError('No debía ejecutar run_churn_backtest')
                predictor.run_backtest = fail_bt
                churn.run_churn_backtest = fail_ch

                tp = os.path.join(tmp, 'target.csv')
                dp = os.path.join(tmp, 'dp.csv')
                write_target(tp, [{'id': '1', 'name': 'Uno', 'rank': 'Associate', 'high': 'Associate',
                                   'vp': 120, 'lp3': 200, 'ov': 200, 'front': 1, 'tot': 1}])
                write_dp(dp, [{'id': '1', 'name': 'Uno', 'high': 'Associate',
                               'vp': [120] * 12, 'lp3': [200] * 12, 'ov': [200] * 12, 'par': ['Associate'] * 12}])
                orig_out, orig_snap = processor.OUTPUT_FILE, snapshots.SNAP_DIR
                processor.OUTPUT_FILE = os.path.join(tmp, 'dataset.json')
                snapshots.SNAP_DIR = os.path.join(tmp, 'snaps')
                try:
                    res = processor.run_integration(tp, dp)
                finally:
                    processor.OUTPUT_FILE, snapshots.SNAP_DIR = orig_out, orig_snap
                self.assertEqual(called['bt'], 0)
                self.assertEqual(called['ch'], 0)
                self.assertEqual(res['forecastModel']['backtest']['note'], 'cached')
        finally:
            processor.MODEL_CACHE_PATH = orig_cache
            predictor.run_backtest = orig_bt
            churn.run_churn_backtest = orig_ch
            if orig_vercel is None:
                os.environ.pop('VERCEL', None)
            else:
                os.environ['VERCEL'] = orig_vercel


class MultiCountryTests(unittest.TestCase):
    """Varios países: cada uno con su dataset, snapshots, departamentos, usuarios y almacenamiento."""

    def setUp(self):
        import countries
        self.countries = countries
        self.tmp = tempfile.mkdtemp()
        self._env = os.environ.get('FOURLIFE_DATA_DIR')
        os.environ['FOURLIFE_DATA_DIR'] = self.tmp
        countries.set_current(None)

    def tearDown(self):
        self.countries.set_current(None)
        if self._env is None:
            os.environ.pop('FOURLIFE_DATA_DIR', None)
        else:
            os.environ['FOURLIFE_DATA_DIR'] = self._env

    def test_catalog_and_paths(self):
        c = self.countries
        codes = {x['code'] for x in c.list_countries()}
        self.assertTrue({'CO', 'VE', 'BR', 'CA'} <= codes)
        self.assertFalse({'GT', 'HN', 'SV', 'NI', 'CR', 'PA', 'BZ'} & codes)   # Centroamérica va junta
        self.assertEqual(c.get('VE')['currency'], 'USD')
        self.assertEqual(c.get('CO')['currency'], 'COP')
        self.assertTrue(c.dataset_file('CO').endswith('dataset.json'))          # compatibilidad con lo ya cargado
        self.assertTrue(c.dataset_file('VE').endswith('dataset_VE.json'))
        self.assertNotEqual(c.snap_dir('VE'), c.snap_dir('CO'))
        self.assertEqual(c.resolve('zz'), c.default_code())

    def test_maps_exist_and_match_departments(self):
        c = self.countries
        for code in ('VE', 'CA', 'BR'):
            g = c.geo(code)
            self.assertTrue(g and g['depts'] and g['viewBox'], code)
            for d in g['depts']:
                self.assertTrue(d['d'].startswith('M') and d['name'] and d['code'], (code, d['code']))
        self.assertEqual(c.dept_code('Zulia', 'VE'), 'VE-V')
        self.assertEqual(c.dept_code('ESTADO ZULIA', 'VE'), 'VE-V')
        self.assertEqual(c.dept_code('Caracas', 'VE'), 'VE-A')
        self.assertEqual(c.dept_code('San José', 'CA'), 'CR-SJ')
        self.assertEqual(c.dept_code('Guatemala', 'CA'), 'GT-GU')
        self.assertEqual(c.dept_code('Tegucigalpa', 'CA'), 'HN-FM')
        self.assertEqual(c.dept_code('San Salvador', 'CA'), 'SV-SS')
        self.assertEqual(c.dept_code('Sao Paulo', 'BR'), 'BR-SP')
        self.assertIsNone(c.dept_code('Narnia', 'VE'))

    def test_dataset_export_name_and_import_rules(self):
        import server
        self.assertEqual(server.export_name('ca', '2026-12-21'), 'dataset_CA_2026-12-21.json')
        self.assertEqual(server.classify_report('dataset_CA_2026-12-21.json.gz', b''), 'dataset')
        self.assertIsNone(server.classify_report('dataset.json', b''))
        self.countries.set_current('VE')
        with self.assertRaises(ValueError):
            server._import_dataset('dataset_CA_2026-12-21.json', b'{}')      # país distinto al activo
        with self.assertRaises(ValueError):
            server._import_dataset('dataset_VE_2026-12-21.json', b'no es json')

    def test_dp_is_kept_after_processing_only_target_next_time(self):
        import storage
        os.environ['MONGODB_URI'] = 'mongomock://keep'
        storage._db = None
        try:
            self.countries.set_current('CO')
            storage.upload_start('Target Report.csv', 'target', 1, 3); storage.upload_part('Target Report.csv', 0, b'abc')
            storage.upload_start('Distributor Performance.csv', 'dp', 1, 3); storage.upload_part('Distributor Performance.csv', 0, b'xyz')
            storage.uploads_clear(keep_names=('Distributor Performance.csv',))
            self.assertEqual([u['name'] for u in storage.uploads_complete()], ['Distributor Performance.csv'])
        finally:
            os.environ.pop('MONGODB_URI', None)
            storage._db = None

    def test_create_country_validation(self):
        c = self.countries
        with self.assertRaises(ValueError):
            c.add_country('V', 'Mal')
        with self.assertRaises(ValueError):
            c.add_country('VE', 'Repetido')
        new = c.add_country('EC', 'Ecuador', 'usd')
        self.assertEqual(new['currency'], 'USD')
        self.assertTrue(new['custom'])
        self.assertTrue(c.valid('EC'))

    def test_pipeline_per_country_is_isolated(self):
        import contextlib, io
        d = self.tmp
        target, dp = os.path.join(d, 'Target Report.csv'), os.path.join(d, 'Distributor Performance.csv')
        write_target(target, [{'id': '1001', 'name': 'Ana', 'rank': 'Builder Elite', 'high': 'Builder Elite', 'vp': 150,
                               'lp3': 3000, 'ov': 3500, 'front': 3, 'tot': 6}])
        write_dp(dp, [{'id': '1001', 'name': 'Ana', 'high': 'Builder Elite', 'vp': [150] * 12, 'lp3': [3000] * 12,
                       'ov': [3500] * 12, 'par': ['Builder Elite'] * 12, 'dept': 'Zulia'}])
        self.countries.set_current('VE')
        with contextlib.redirect_stdout(io.StringIO()):
            payload = processor.run_integration(target, dp)
        self.assertTrue(os.path.exists(os.path.join(d, 'dataset_VE.json')))
        self.assertFalse(os.path.exists(os.path.join(d, 'dataset.json')))        # Colombia intacta
        self.assertTrue(os.path.exists(os.path.join(d, 'snapshots_VE', '2026-11.json')))
        depts = payload['network']['departmentsAll']
        self.assertEqual([(x['code'], x['name']) for x in depts], [('VE-V', 'Zulia')])
        a = payload['affiliates'][0]
        self.assertFalse(a['builderBonus']['eligible'])                           # el bono en COP solo aplica a Colombia
        self.assertFalse(payload['dpCacheInfo']['cached'])
        self.assertTrue(os.path.exists(os.path.join(d, 'dp_cache_VE.json.gz')))
        self.assertFalse(os.path.exists(os.path.join(d, 'dp_cache.json.gz')))
        # Segunda corrida Target-only (dist_perf_path=None) reutiliza dp_cache_VE
        with contextlib.redirect_stdout(io.StringIO()):
            payload2 = processor.run_integration(target, None)
        self.assertTrue(payload2['dpCacheInfo']['cached'])
        self.assertTrue(payload2['coverage']['performance']['cached'])
        self.assertEqual(len(payload2['affiliates']), len(payload['affiliates']))
        # Si otro país no tiene caché DP, Target-only lanza ValueError claro
        self.countries.set_current('CO')
        with self.assertRaises(ValueError):
            processor.run_integration(target, None)

    def test_users_country_access(self):
        import auth
        import mongomock
        import storage
        storage.set_database(mongomock.MongoClient()['t'])
        os.environ['ADMIN_EMAILS'] = 'jefe@gmail.com'
        os.environ['FOURLIFE_SESSION_SECRET'] = 'x' * 40
        try:
            auth.set_user('ana@gmail.com', 'viewer', 'jefe@gmail.com', ['ve', 'PA'])
            auth.set_user('luis@gmail.com', 'viewer', 'jefe@gmail.com')               # sin lista: todos
            ana = {'role': auth.role_of('ana@gmail.com'), 'countries': auth.countries_of('ana@gmail.com')}
            self.assertEqual(ana['countries'], ['PA', 'VE'])
            self.assertTrue(auth.can_access_country(ana, 've'))
            self.assertFalse(auth.can_access_country(ana, 'CO'))
            self.assertEqual(auth.countries_of('luis@gmail.com'), ['*'])
            self.assertTrue(auth.can_access_country({'role': 'admin'}, 'BR'))
            s = auth.read_session(auth.make_session('ana@gmail.com'))
            self.assertEqual(s['countries'], ['PA', 'VE'])
        finally:
            os.environ.pop('ADMIN_EMAILS', None)
            os.environ.pop('FOURLIFE_SESSION_SECRET', None)
            storage.set_database(None)

    def test_users_view_vs_edit_permissions(self):
        import auth
        import mongomock
        import storage
        storage.set_database(mongomock.MongoClient()['t'])
        os.environ['ADMIN_EMAILS'] = 'jefe@gmail.com'
        os.environ['FOURLIFE_SESSION_SECRET'] = 'x' * 40
        try:
            auth.set_user('eva@gmail.com', 'viewer', 'jefe@gmail.com', ['VE'], ['PA'])      # ve VE, edita PA
            auth.set_user('old@gmail.com', 'viewer', 'jefe@gmail.com', ['CO'])              # solo ver
            s = auth.read_session(auth.make_session('eva@gmail.com'))
            self.assertEqual(s['editCountries'], ['PA'])
            self.assertTrue(auth.can_access_country(s, 'PA'))       # editar implica poder ver
            self.assertTrue(auth.can_access_country(s, 've'))
            self.assertFalse(auth.can_access_country(s, 'CO'))
            self.assertTrue(auth.can_edit_country(s, 'pa'))
            self.assertFalse(auth.can_edit_country(s, 'VE'))        # VE solo lectura
            old = auth.read_session(auth.make_session('old@gmail.com'))
            self.assertFalse(auth.can_edit_country(old, 'CO'))
            self.assertTrue(auth.can_edit_country({'role': 'admin'}, 'BR'))
            auth.set_user('all@gmail.com', 'viewer', 'jefe@gmail.com', ['*'], ['*'])
            self.assertTrue(auth.can_edit_country(auth.read_session(auth.make_session('all@gmail.com')), 'GT'))
        finally:
            os.environ.pop('ADMIN_EMAILS', None)
            os.environ.pop('FOURLIFE_SESSION_SECRET', None)
            storage.set_database(None)

    def test_storage_is_separated_by_country(self):
        import gzip
        import mongomock
        import storage
        storage.set_database(mongomock.MongoClient()['t'])
        try:
            storage.dataset_put(b'{"c":"co"}', {'activeMonth': '2026-12'}, country='CO')
            storage.dataset_put(b'{"c":"ve"}', {'activeMonth': '2026-11'}, country='VE')
            self.assertEqual(gzip.decompress(storage.dataset_gz('CO')), b'{"c":"co"}')
            self.assertEqual(gzip.decompress(storage.dataset_gz('VE')), b'{"c":"ve"}')
            self.assertEqual(storage.dataset_meta('VE')['activeMonth'], '2026-11')
            self.assertIsNone(storage.dataset_meta('PA'))
            # reportes subidos
            storage.upload_start('Target_Report.csv', 'target', 1, 3, country='VE')
            storage.upload_part('Target_Report.csv', 0, b'abc', country='VE')
            self.assertEqual(len(storage.uploads_complete('VE')), 1)
            self.assertEqual(storage.uploads_complete('CO'), [])
            storage.uploads_clear('CO')                                            # no borra los de VE
            self.assertEqual(len(storage.uploads_complete('VE')), 1)
            # snapshots
            d1, d2, d3 = (os.path.join(self.tmp, n) for n in ('a', 'b', 'c'))
            os.makedirs(d1)
            open(os.path.join(d1, '2026-11.json'), 'w').write('{"x":1}')
            storage.snapshots_up(d1, country='VE')
            self.assertEqual(storage.snapshots_down(d2, country='VE'), 1)
            self.assertEqual(storage.snapshots_down(d3, country='CO'), 0)
        finally:
            storage.set_database(None)


class BogotaTimeTests(unittest.TestCase):
    def test_server_time_is_bogota(self):
        import time
        from datetime import datetime, timezone
        import clock
        inst = datetime(2027, 1, 1, 3, 30, tzinfo=timezone.utc).timestamp()      # en UTC ya es enero; en Bogotá, 31 de diciembre
        self.assertEqual(clock.from_timestamp(inst).isoformat(), '2026-12-31T22:30:00-05:00')
        self.assertTrue(clock.iso().endswith('-05:00'))
        self.assertLess(abs(datetime.fromisoformat(clock.iso()).timestamp() - time.time()), 2)


class ChangesTests(unittest.TestCase):
    """Validación previa y "qué cambió" entre cargas."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self._orig = (processor.OUTPUT_FILE, snapshots.SNAP_DIR, processor.MODEL_CACHE_PATH)
        self._env = os.environ.pop('FOURLIFE_DATA_DIR', None)
        os.environ['FOURLIFE_DATA_DIR'] = self.tmp.name
        processor.OUTPUT_FILE = os.path.join(self.tmp.name, 'dataset.json')
        snapshots.SNAP_DIR = os.path.join(self.tmp.name, 'snapshots')
        processor.MODEL_CACHE_PATH = os.path.join(self.tmp.name, 'models.json')

    def tearDown(self):
        processor.OUTPUT_FILE, snapshots.SNAP_DIR, processor.MODEL_CACHE_PATH = self._orig
        os.environ.pop('FOURLIFE_DATA_DIR')
        if self._env is not None:
            os.environ['FOURLIFE_DATA_DIR'] = self._env
        self.tmp.cleanup()

    def load(self, people, n):
        import contextlib
        import io
        with contextlib.redirect_stdout(io.StringIO()):
            return processor.run_integration(*write_reports(self.tmp.name, people, n))['changes']

    def test_changes_between_uploads(self):
        import copy
        people = random_people(200)
        self.assertIsNone(self.load(people, 100))                       # primera carga: nada con qué comparar
        import json
        with open(processor.OUTPUT_FILE, encoding='utf-8') as f:
            back = processor.hydrate_dataset(json.load(f))['affiliates']
        evals = [x['advancementEval'] for x in back if x['inTargetReport']]
        self.assertTrue(all('progress' in e for e in evals))            # la evaluación de avance no se pierde al empaquetar
        self.assertTrue(any(e['progress'] > 0 for e in evals))
        people[1]['vp'][0], people[2]['vp'][0], people[3]['high'] = 0, 250, 'Associate'
        base = self.load(people, 100)
        new = copy.deepcopy(people)
        new[1]['vp'][0], new[2]['vp'][0], new[3]['high'] = 130, 60, 'Bronze'
        new.append(dict(copy.deepcopy(people[0]), id='99999'))
        new.insert(100, new.pop())                                      # persona nueva en el Target Report
        c = self.load(new, 101)
        self.assertEqual(c['lists']['activated'], [['1001', 0, 130]])
        self.assertEqual(c['lists']['dropped'], [['1002', 250, 60]])
        self.assertEqual(c['lists']['rankUp'], [['1003', 'associate', 'bronze']])
        self.assertEqual([r[0] for r in c['lists']['new']], ['99999'])
        self.assertEqual(c['counts']['stopped'], 0)                     # mismo mes cerrado
        self.assertEqual(self.load(new, 101), c)                        # repetir la carga no borra la comparación
        self.assertNotEqual(base, c)

    def test_stopped_only_when_a_new_month_closes(self):
        import changes
        P = lambda *a: changes.Person(processor.RANK_BY_ID['builder']['order'], *a[1:])
        prev = {'month': '2026-11', 'lastClosed': '2026-10', 'generatedAt': 'x', 'changes': None,
                'people': {'1': P(1, 'builder', None, False), '2': P(1, 'builder', None, False)}}
        affs = [{'id': i, 'rankId': 'builder', 'highestRank': 'builder', 'vp': now, 'history': [{'vp': now}, {'vp': 120, 'ov': 5}]}
                for i, now in (('1', 0), ('2', 100))]
        c = changes.diff(prev, '2026-12', '2026-11', affs, processor.RANK_BY_ID)
        self.assertEqual(c['lists']['stopped'], [['1', 120, 0]])
        self.assertEqual(changes.diff(prev, '2026-11', '2026-10', affs, processor.RANK_BY_ID), None)
        self.assertIsNone(changes.diff(prev, '2026-09', '2026-08', affs, processor.RANK_BY_ID))

    def test_review_flags_only_suspicious_reports(self):
        import changes
        people = lambda n, vp=100, start=0, ov=500: [{'id': str(start + i), 'vp': vp, 'ov': ov} for i in range(n)]
        prev = {'month': '2026-11', 'generatedAt': 'x', 'totals': changes._totals([100] * 200),
                'people': {str(i): None for i in range(200)}}
        alerts = lambda month, affs, prev=prev, **st: changes.review(prev, month, affs, {'rows': len(affs), 'skipped': 0, **st})['alerts']
        self.assertEqual(alerts('2026-11', people(205, 110)), [])
        self.assertEqual(alerts('2026-12', people(200, 5)), [])         # empieza el mes: es normal que el VP sea bajo
        self.assertEqual(alerts('2026-11', people(200), None), [])      # primera carga
        for bad in (('2026-10', people(200)), ('2026-11', people(60)), ('2026-11', people(200, 50)), ('2026-12', people(200, 5000)),
                    ('2026-11', people(200, start=5000)), ('2026-11', people(200, ov=0))):
            self.assertEqual(len(alerts(*bad)), 2 if len(bad[1]) == 60 else 1, bad[0])
        self.assertEqual(len(alerts('2026-11', people(200), skipped=90)), 1)

    def test_thousands_separator(self):
        for s, v in (('1,234', 1234), ('1,234,567', 1234567), ('1.234.567', 1234567), ('12,5', 12.5), ('1.234', 1.234), ('0,125', .125)):
            self.assertEqual(processor.clean_num(s), v, s)

    def test_followups_shared_in_file_and_mongo(self):
        import countries
        import followups
        import mongomock
        import storage
        mark = {'month': '2026-11', 'id': '77', 'type': 'churn', 'status': 'no_answer', 'note': ' llamar el lunes '}
        for db in (None, mongomock.MongoClient().db):
            storage.set_database(db)
            try:
                countries.set_current('CO')
                followups.save(mark, 'ana@x.co')
                key, rec = followups.save({**mark, 'status': 'committed', 'note': ''}, 'luis@x.co')
                self.assertEqual(followups.for_month('2026-11'), {'77:churn': rec})
                self.assertEqual((rec['status'], rec['by']), ('committed', 'luis@x.co'))
                self.assertEqual([(r['by'], r['note']) for r in rec['log']], [('ana@x.co', 'llamar el lunes'), ('luis@x.co', '')])
                self.assertEqual(followups.for_month('2026-12'), {})
                countries.set_current('CA')
                self.assertEqual(followups.for_month('2026-11'), {})     # cada país tiene lo suyo
                for bad in ({'status': 'x'}, {'type': 'x'}, {'id': 'a:b'}, {'id': 7}, {'month': '2026-13'}, {'note': 3}):
                    self.assertRaises(ValueError, followups.save, {**mark, **bad}, 'x')
                self.assertRaises(ValueError, followups.save, None, 'x')
            finally:
                countries.set_current('CO')
                storage.set_database(None)


NODE_PREP = r"""
const fs = require('fs'), vm = require('vm'), path = require('path');
const [, , base, out, maxRows, maxBytes, ...files] = process.argv;
const Papa = require(path.join(base, 'js/vendor/papaparse.min.js'));
const ctx = { Papa, Blob, Response, CompressionStream, DecompressionStream, TextDecoder, Uint8Array, BigInt };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(base, 'js/csvworker.js'), 'utf8'), ctx);
(async () => {
  const parts = {}, meta = {};
  for (const p of files) {
    const b = fs.readFileSync(p), name = path.basename(p);
    const text = await ctx.readText({ arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) });
    const kind = ctx.classify(name, text);
    parts[kind] = kind === 'target' ? ctx.cleanTarget(text) : ctx.cleanPerformance(text);
    meta[kind] = { name, size: b.length };
  }
  const batches = await ctx.makeBatches(parts, meta, +maxRows, +maxBytes);
  batches.forEach((g, i) => fs.writeFileSync(path.join(out, i + '.gz'), Buffer.from(g)));
})().catch(e => { console.error(e); process.exit(1); });
"""


def random_people(n, seed=3):
    import random
    R = random.Random(seed)
    names = ['Associate', 'Builder', 'Builder Elite', 'Diamond', 'Diamond Elite', 'Presidential', 'Bronze', 'Affiliate']
    out = []
    for i in range(n):
        q = R.randrange(len(names) - 1)
        vol = lambda top: [round(R.uniform(0, top), 2) if R.random() < .7 else 0 for _ in range(12)]
        vp = [R.choice([0, 60, 100, 104.5, 130, 250]) for _ in range(12)]
        out.append({'id': str(1000 + i), 'name': f'Peña Ñandú {i}', 'high': names[q], 'rank': names[max(0, q - R.randrange(3))],
                    'vp': vp, 'lp3': vol(6000 * (q + 1) / 3), 'ov': vol(40000 * (q + 1) / 3),
                    'par': [names[max(0, q - R.randrange(3))] for _ in range(12)],
                    'front': R.randrange(8), 'tot': R.randrange(14), 'be': R.randrange(4)})
    return out


def write_reports(d, people, n_target):
    tp, dp = os.path.join(d, 'Target Report.csv'), os.path.join(d, 'Distributor Performance.csv')
    write_target(tp, [dict(p, vp=p['vp'][0], lp3=p['lp3'][0] * 1.1, ov=p['ov'][0] * 1.1) for p in people[:n_target]])
    write_dp(dp, people)
    return tp, dp


class OpportunitiesTests(unittest.TestCase):
    def test_rank_dates_survive_pack_and_hydrate(self):
        aff = make_aff(1, rankDates={'diamond': '2024-12'})
        payload = {'affiliates': [aff, make_aff(2)], 'monthsTracked': []}
        back = processor.hydrate_dataset(processor.pack_dataset(payload))['affiliates']
        self.assertEqual(back[0]['rankDates'], {'diamond': '2024-12'})
        self.assertEqual(back[1]['rankDates'], {})

    def test_hydrate_accepts_datasets_without_rank_dates(self):
        packed = processor.pack_dataset({'affiliates': [make_aff(1)], 'monthsTracked': []})
        packed['rows'] = [r[:29] for r in packed['rows']]
        self.assertEqual(processor.hydrate_dataset(packed)['affiliates'][0]['rankDates'], {})

    def test_country_summary_counts_only_verifiable_forecasts(self):
        fc = {'eligible': True, 'probability': {'0': 95, '1': 50, '3': 80}}
        base = dict(inTargetReport=True, forecast=fc, vp=120, advancementEval={'progress': 50})
        people = [dict(base, id='1'),
                  dict(base, id='2', vp=40, advancementEval={'status': 'below_highrank', 'progress': 50}),
                  {'id': '3', 'inTargetReport': False, 'vp': 300, 'churn': {'risk': 70}}]
        s = country_summary.summarize({'activeMonth': '2026-11', 'affiliates': people})
        self.assertEqual((s['people'], s['inTarget'], s['activeNow']), (3, 2, 1))
        self.assertEqual((s['ready'], s['expected1'], s['expected3'], s['atRisk']), (1, 0.5, 0.8, 1))


class ForecastExtensionsTests(unittest.TestCase):
    def test_extra_features_match_between_scalar_and_vectorized(self):
        np = predictor.np
        series = [[0, 0, 120, 100, 0, 130, 140, 150, 90], [50, 100]]
        for s in series:
            tail = predictor.window(np.array([s], float), len(s) - 1, 7)
            vol = predictor._Vol(*[np.array([float(s[-1])])] * 3, tail, tail * 10, tail * 20, np.array([len(s)]))
            got = [float(c[0]) for c in vol.extra(np.array([1000.0]))]
            want = predictor.extra_features(s, [x * 10 for x in s], [x * 20 for x in s], 1000.0)
            for a, b in zip(got, want):
                self.assertAlmostEqual(a, b)

    def test_boosting_learns_a_non_linear_rule_and_matches_scalar(self):
        np = predictor.np
        X = np.random.RandomState(1).rand(2000, 3)
        y = ((X[:, 0] > 0.5) != (X[:, 1] > 0.5)).astype(float)          # XOR: una logística no puede
        model = json.loads(json.dumps(boosting.train(X, y)))           # debe sobrevivir a JSON
        ps = predictor.predict_logistic_np(model, X)
        self.assertGreater(predictor._auc(ps, y), 0.9)
        self.assertAlmostEqual(predictor.predict_logistic(model, X[0].tolist()), ps[0])

    def test_candidate_is_not_adopted_without_a_real_gain(self):
        np = predictor.np
        rng = np.random.RandomState(3)
        X = rng.rand(3000, len(predictor.FEATURE_NAMES) + len(predictor.EXTRA_FEATURES))
        y = (rng.rand(3000) < 0.1).astype(float)                        # ruido puro
        best, table = predictor.select_model(X, y, np.repeat(np.arange(6), 500))
        self.assertEqual((best, len(table)), ('logistica', 3))

    def test_retention_cohorts(self):
        np = predictor.np
        V = np.array([[0, 0, 0, 0, 120, 0],          # nuevo (empezó hace 1 mes antes de t=6)
                      [120, 0, 0, 0, 0, 0],          # inactivo que estuvo activo
                      [0, 0, 0, 0, 0, 0],            # nunca activo
                      [110, 110, 110, 110, 110, 110]], float)
        self.assertEqual(retention._cohort('risk3', V, 6)[0].tolist(), [3])
        self.assertEqual(retention._cohort('react3', V, 6)[0].tolist(), [0, 1])
        i, (age,) = retention._cohort('stay3', V, 6)
        self.assertEqual((i.tolist(), age.tolist()), ([0], [1.0]))

    def test_outlook_survives_pack_and_hydrate(self):
        payload = {'affiliates': [make_aff(1, outlook={'react3': 12.5})], 'monthsTracked': []}
        back = processor.hydrate_dataset(processor.pack_dataset(payload))['affiliates']
        self.assertEqual(back[0]['outlook'], {'react3': 12.5})

    def test_preview_flags_suspicious_report_without_saving(self):
        people = [dict(make_aff(i), lp3=0, ov=10, vp=120) for i in range(3)]
        with tempfile.TemporaryDirectory() as d:
            target = os.path.join(d, 'dataset.json')
            p = preview.build(target, ('2026-11', people + [people[0]], 'Target.csv'))
            self.assertFalse(os.path.exists(target))
        self.assertEqual((p['target']['loaded'], p['target']['duplicates'], p['target']['active']), (4, 1, 4))
        self.assertIn('LP 3 niveles', p['target']['empty'])
        self.assertTrue(any('repetidos' in a for a in p['alerts']))


class CountryDeleteTests(unittest.TestCase):
    def test_only_custom_countries_are_deleted_with_their_data(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d, unittest.mock.patch.dict(os.environ, {'FOURLIFE_DATA_DIR': d}), \
                unittest.mock.patch.object(countries.storage, 'enabled', lambda: False):
            countries.add_country('EC', 'Ecuador')
            path = countries.dataset_file('EC')
            open(path, 'w').close()
            countries.delete_country('EC')
            self.assertFalse(countries.valid('EC'))
            self.assertFalse(os.path.exists(path))
            for builtin in ('CO', 'VE', 'ZZ'):
                with self.assertRaises(ValueError):
                    countries.delete_country(builtin)


class VectorizedTests(unittest.TestCase):
    """Los cálculos por lotes (NumPy) deben dar lo mismo que las fórmulas escalares."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        tp, dp = write_reports(self.tmp.name, random_people(700), 400)
        self.month, self.target = processor.process_target_report(tp)
        self.months, self.hist = processor.process_distributor_performance(dp)

    def tearDown(self):
        self.tmp.cleanup()

    def test_forecast_batch_equals_scalar(self):
        import copy
        cfg = predictor.load_config()
        models = predictor.run_backtest(self.hist, processor.RANK_BY_ID, processor.RANK_BY_ORDER)['models']
        self.assertEqual(set(models), {'1', '3', '6'})
        for curve in (models, {}):
            for structural in (True, False):
                def build():
                    items = []
                    for a in copy.deepcopy(self.target):
                        rec = self.hist[a['id']]
                        processor.assign_current_rank(a, rec['highestRank'])
                        a['inTargetReport'] = structural
                        items.append((a, processor.evaluate_affiliate_advancement(a), rec['history'][::-1], structural, False))
                    return items
                fast, slow = build(), build()
                processor.attach_forecasts(fast, cfg, curve)
                np_, predictor.np = predictor.np, None
                try:
                    processor.attach_forecasts(slow, cfg, curve)
                finally:
                    predictor.np = np_
                self.assertEqual([x[0] for x in fast], [x[0] for x in slow])
                self.assertEqual([x[1] for x in fast], [x[1] for x in slow])

    def test_churn_batch_equals_scalar(self):
        model = churn.run_churn_backtest(self.hist, processor.RANK_BY_ID)['model']
        items = [(r, processor.RANK_BY_ID[r['highestRank']]['order']) for r in self.hist.values()]
        slow = [churn.predict_churn(model, *it) for it in items]
        self.assertEqual(churn.predict_churn_batch(model, items), slow)
        self.assertTrue(any(slow))

    def test_empirical_stats_equal_scalar(self):
        fast = predictor.empirical_rank_stats(self.hist, processor.RANK_SPECS, processor.RANK_BY_ID)
        np_, predictor.np = predictor.np, None
        try:
            slow = predictor.empirical_rank_stats(self.hist, processor.RANK_SPECS, processor.RANK_BY_ID)
        finally:
            predictor.np = np_
        self.assertEqual(fast, slow)


class DirectImportTests(unittest.TestCase):
    """Reportes limpiados por js/csvworker.js y enviados en gzip a /api/import/direct."""

    def setUp(self):
        import shutil
        import mongomock
        import storage
        import countries
        if not shutil.which('node'):
            self.skipTest('node no está instalado')
        self.storage = storage
        self.tmp = tempfile.TemporaryDirectory()
        self.d = self.tmp.name
        self._env = {k: os.environ.get(k) for k in ('FOURLIFE_DATA_DIR', 'VERCEL', 'FOURLIFE_AUTH')}
        self._orig = (processor.OUTPUT_FILE, snapshots.SNAP_DIR, processor.MODEL_CACHE_PATH)
        import server
        self.server = server
        self._srv = (server.DATA_DIR, server.UPLOADS_DIR, server.DATASET_FILE)
        os.environ.update(FOURLIFE_DATA_DIR=self.d, FOURLIFE_AUTH='off')
        server.DATA_DIR, server.UPLOADS_DIR = self.d, os.path.join(self.d, 'uploads')
        server.DATASET_FILE = processor.OUTPUT_FILE = os.path.join(self.d, 'dataset.json')
        snapshots.SNAP_DIR = os.path.join(self.d, 'snapshots')
        processor.MODEL_CACHE_PATH = os.path.join(self.d, 'models.json')
        countries.set_current('CO')
        storage.set_database(mongomock.MongoClient().db)

    def tearDown(self):
        self.storage.set_database(None)
        processor.OUTPUT_FILE, snapshots.SNAP_DIR, processor.MODEL_CACHE_PATH = self._orig
        self.server.DATA_DIR, self.server.UPLOADS_DIR, self.server.DATASET_FILE = self._srv
        for k, v in self._env.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        self.tmp.cleanup()

    def batches(self, *files, max_rows=40000, max_bytes=3500000):
        import subprocess
        out = tempfile.mkdtemp(dir=self.d)
        js = os.path.join(out, 'prep.js')
        with open(js, 'w', encoding='utf-8') as f:
            f.write(NODE_PREP)
        base = os.path.dirname(os.path.abspath(processor.__file__))
        subprocess.run(['node', js, base, out, str(max_rows), str(max_bytes), *files], check=True)
        res = []
        for i in range(len(os.listdir(out)) - 1):
            with open(os.path.join(out, f'{i}.gz'), 'rb') as f:
                res.append(f.read())
        return res

    def quiet(self, fn, *a, **kw):
        import contextlib
        import io
        with contextlib.redirect_stdout(io.StringIO()):
            return fn(*a, **kw)

    def assert_same_as_python(self, tp, dp, **kw):
        data = [self.server._decode_batch(b) for b in self.batches(tp, dp, **kw)]
        py_t, py_d = processor.process_target_report(tp), processor.process_distributor_performance(dp)
        stats = json_copy(processor.PARSE_STATS)
        self.assertEqual(processor.target_from_clean([x['target'] for x in data if x.get('target')]), py_t)
        self.assertEqual(processor.dp_from_clean([x['dp'] for x in data if x.get('dp')]), py_d)
        self.assertEqual(processor.PARSE_STATS, stats)
        return len(data)

    def test_browser_cleaning_equals_python_parser(self):
        tp, dp = write_reports(self.d, random_people(300), 120)
        self.assertEqual(self.assert_same_as_python(tp, dp), 1)
        self.assertGreater(self.assert_same_as_python(tp, dp, max_rows=50, max_bytes=9000), 5)   # lotes

    def test_browser_cleaning_dirty_csv(self):
        head = ['Print', 'DistId', 'EnglishName', 'Name', 'RankDescription', 'HighRankDescription', 'LP', 'Lvl3GLP', 'OrgLP',
                'TotalEnrolled', 'FrontLineEnrolled', 'DiamLegs', 'BillState', 'LastUpdated', 'MobilePhone']
        rows = [['Reporte', 'generado'], [], head,
                ['', '77.0', '', 'Solo Nombre', 'diamante élite', 'Oro', '1,234.56', '1.234,56', ' 12,5 ', '3.0', '2', '1', 'BOG', '', '+57 1'],
                ['', '5E3', 'Núñez, "Pepe"', '', 'x', '', 'abc', '-5', 'nan', '', '', '', '', '46022', ''],
                ['', '78', 'Miles', '', '', '', '1,234', '1,234,567', '1.234.567', '', '', '', '', '', ''],
                ['', '', 'Sin Id', '', '', '', '1', '1', '1', '1', '1', '', '', '', ''],
                ['', '0', 'Cero', '', '', '', '1', '1', '1', '1', '1', '', '', '', ''],
                ['', 'AB9', '', '', '', '', '1', '1', '1', '1', '1', '', '', '', ''],
                [''] * 15, ['Total', '3']]
        tp = os.path.join(self.d, 'Target.csv')
        with open(tp, 'w', encoding='cp1252', newline='') as f:
            csv.writer(f).writerows(rows)
        people = random_people(5)
        people[3]['id'] = people[1]['id']                                        # duplicado: gana el último
        people[4]['id'] = ''
        people[2]['vp'] = people[2]['lp3'] = people[2]['ov'] = [''] * 12           # sin volumen
        dp = os.path.join(self.d, 'Distributor Performance.csv')
        write_dp(dp, people)
        self.assert_same_as_python(tp, dp)
        self.assertEqual(processor.PARSE_STATS['dp']['duplicates'], 1)

    def post(self, port, path, body):
        import json
        import urllib.error
        import urllib.request
        try:
            with urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}{path}', data=body, method='POST')) as r:
                return r.status, json.load(r)
        except urllib.error.HTTPError as e:
            with e:
                return e.code, json.load(e)

    def test_http_batches_models_and_multipart(self):
        import http.server
        import json
        import threading
        import urllib.request
        tp, dp = write_reports(self.d, random_people(900), 300)
        base = self.quiet(processor.run_integration, tp, dp)                      # carga local de siempre: entrena
        self.assertTrue(base['forecastModel']['models'])
        self.assertTrue(self.storage.models_get('CO')['churn_res']['model'])     # coeficientes en MongoDB
        os.environ['VERCEL'] = '1'
        orig_bt = predictor.run_backtest
        predictor.run_backtest = lambda *a, **k: self.fail('la nube no debe reentrenar por defecto')
        srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), self.server.IntelligenceHubHandler)
        self.server.IntelligenceHubHandler.log_message, log = lambda *a: None, self.server.IntelligenceHubHandler.log_message
        th = threading.Thread(target=srv.serve_forever, daemon=True)
        th.start()
        port = srv.server_address[1]
        try:
            bs = self.batches(tp, dp, max_rows=400, max_bytes=40000)
            self.assertGreater(len(bs), 2)
            url = lambda i, uid: f'/api/import/direct?upload_id={uid}&batch_index={i}&total_batches={len(bs)}'
            st, r = self.quiet(self.post, port, url(len(bs) - 1, 'incompleta-1'), bs[-1])
            self.assertEqual((st, r['error']), (409, 'missing_batches'))
            for i, b in enumerate(bs):
                st, r = self.quiet(self.post, port, url(i, 'carga-0001'), b)
                self.assertEqual(st, 200, r)
                self.assertEqual(bool(r.get('partial')), i < len(bs) - 1)
            self.assertEqual(r['activeMonth'], '2026-11')
            self.assertEqual(self.storage.db().blobs.count_documents({'blob': 'batch:carga-0001'}), 0)
            gz = self.storage.dataset_gz()
            import gzip
            got = processor.hydrate_dataset(json.loads(gzip.decompress(gz)))
            want = processor.hydrate_dataset(processor.pack_dataset(base))
            self.assertEqual(got['affiliates'], json_copy(want['affiliates']))
            self.assertEqual(got['stats'], want['stats'])
            self.assertIsNotNone(self.storage.db().snapshots.find_one({'_id': '2026-11'}))

            one = self.batches(tp)                                                # solo Target: reutiliza el Performance
            st, r = self.quiet(self.post, port, '/api/import/direct', one[0])
            self.assertEqual((st, r.get('kind')), (200, 'full'), r)

            # Reporte sospechoso: no toca nada hasta confirmarlo; y el seguimiento se comparte
            half = self.batches(write_reports(tempfile.mkdtemp(dir=self.d), random_people(900), 100)[0])[0]
            before = self.storage.dataset_meta()['version']
            st, r = self.quiet(self.post, port, '/api/import/direct', half)
            self.assertEqual((st, len(r['check']['alerts']) > 0, r['check']['prev']['people']), (409, True, 300))
            self.assertEqual(self.storage.dataset_meta()['version'], before)
            st, r = self.quiet(self.post, port, '/api/import/direct?force=1', half)
            self.assertEqual((st, r['check']['people']), (200, 100))
            mark = {'month': '2026-11', 'id': '1000', 'type': 'close', 'status': 'contacted'}
            self.assertEqual(self.post(port, '/api/followups', json.dumps(mark).encode())[0], 200)
            self.assertEqual(self.post(port, '/api/followups', b'{')[0], 400)
            with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/followups?month=2026-11') as f:
                self.assertEqual(json.load(f)['items']['1000:close']['by'], 'local')

            for bad in (b'no es gzip', gzip.compress(b'{"v":1,"target":{"rows":[[1]]}}'), gzip.compress(b'[]'), one[0][:-20]):
                self.assertEqual(self.quiet(self.post, port, '/api/import/direct', bad)[0], 400)

            # Dataset mayor al límite de respuesta de Vercel: se anuncia y se baja por partes
            self.storage.db().meta.update_one({'_id': 'dataset'}, {'$set': {'gzBytes': 5_000_000}})
            get = lambda p: urllib.request.urlopen(f'http://127.0.0.1:{port}{p}').read()
            info = json.loads(get('/data/dataset.json?parts=1'))
            self.assertTrue(info['multipart'])
            raw = b''.join(get(f'/data/dataset.json?part={i}&version={info["version"]}') for i in range(info['parts']))
            self.assertEqual(raw, self.storage.dataset_gz())

            predictor.run_backtest = orig_bt
            st, r = self.quiet(self.post, port, '/api/models/retrain', b'')
            self.assertEqual(st, 200, r)
        finally:
            predictor.run_backtest = orig_bt
            self.server.IntelligenceHubHandler.log_message = log
            srv.shutdown()
            srv.server_close()

    def test_imported_dataset_brings_its_models(self):
        import json
        tp, dp = write_reports(self.d, random_people(900), 300)
        packed = processor.pack_dataset(self.quiet(processor.run_integration, tp, dp))
        self.storage.db().models.delete_many({})
        self.server._import_dataset('dataset_CO_2026-12-21.json', json.dumps(packed).encode('utf-8'))
        self.assertEqual(self.storage.models_get('CO')['calib_curve'], packed['forecastModel']['models'])

    def test_country_is_not_queried_per_affiliate(self):
        import countries
        tp, dp = write_reports(self.d, random_people(600), 100)
        calls, orig = [0], countries.list_countries
        countries.list_countries = lambda: calls.__setitem__(0, calls[0] + 1) or orig()
        try:
            self.quiet(processor.run_integration, tp, dp)
        finally:
            countries.list_countries = orig
        self.assertLess(calls[0], 10)


def json_copy(x):
    import json
    return json.loads(json.dumps(x))


if __name__ == '__main__':
    unittest.main()
