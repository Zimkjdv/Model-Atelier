import unittest
from unittest.mock import patch
from uuid import uuid4

import httpx

from backend import jobs, krea2_workflows, recipe_registry, test_api, test_flux_catalog
from scripts.krea2_fixture import definitions

ENGINE = test_flux_catalog.ENGINE


class Krea2ApiTests(unittest.TestCase):
    setUp = test_api.ApiTests.setUp
    tearDown = test_api.ApiTests.tearDown

    def request(self):
        return dict(
            engine_url=ENGINE,
            prompt='  茶壺與窗光\nEditorial photograph.  ',
            seed=str(2**64 - 1),
            width=1024,
            height=1280,
            request_id=str(uuid4()),
        )

    def test_recipe_readiness_checks_live_nodes_without_reserving_or_dispatching(self):
        nodes = definitions()
        remote = test_flux_catalog.remote_for(nodes)
        with patch.object(self.host, 'http_client', return_value=remote):
            ready = self.client.get('/api/krea2/readiness')
            nodes['CLIPLoader']['input']['required']['clip_name'] = [[]]
            blocked = self.client.get('/api/krea2/readiness')
        self.assertEqual(ready.status_code, 200, ready.text)
        self.assertTrue(ready.json()['ready'])
        self.assertEqual(ready.json()['engine_url'], ENGINE)
        self.assertFalse(blocked.json()['ready'])
        self.assertIn('clip_name', blocked.json()['message'])
        self.assertEqual(jobs.list_all(self.db), [])
        remote.post.assert_not_awaited()

    def test_krea2_recipe_is_frozen_in_jobs_and_preserved_in_drafts(self):
        source = krea2_workflows.PLAN['generation']
        selection = dict(template_id='krea2', template_version=1)
        payload = self.request() | dict(
            prompt=source['prompt'],
            seed=source['seed'],
            width=1024,
            height=1024,
            template_selection=selection,
        )
        remote = test_flux_catalog.remote_for(definitions())
        remote.post.return_value = httpx.Response(
            200,
            json={'prompt_id': payload['request_id']},
            request=httpx.Request('POST', ENGINE + '/prompt'),
        )
        with patch.object(self.host, 'http_client', return_value=remote):
            job = self.client.post('/api/krea2/generate', json=payload)
            with patch.object(recipe_registry, 'load', side_effect=ValueError('invalid registry')):
                replay = self.client.post('/api/krea2/generate', json=payload)
            different_recipe = {
                key: value for key, value in payload.items() if key != 'template_selection'
            }
            conflict = self.client.post('/api/krea2/generate', json=different_recipe)
        self.assertEqual(job.status_code, 200, job.text)
        self.assertEqual(job.json()['status'], 'queued')
        recipe = job.json()['template_context']
        self.assertEqual(recipe['selection'], selection)
        self.assertFalse(recipe['modified'])
        self.assertEqual(replay.json(), job.json())
        self.assertEqual(conflict.status_code, 409)
        remote.post.assert_awaited_once()
        draft = self.client.post(
            '/api/krea2/drafts',
            json={key: value for key, value in payload.items() if key != 'request_id'},
        )
        self.assertEqual(draft.status_code, 200, draft.text)
        self.assertEqual(draft.json()['template_selection'], selection)

    def test_lost_receipt_preserves_exact_workflow_and_single_dispatch(self):
        payload = self.request()
        remote = test_flux_catalog.remote_for(definitions())
        remote.post.side_effect = httpx.ReadTimeout('response lost')
        with patch.object(self.host, 'http_client', return_value=remote):
            result = self.client.post('/api/krea2/generate', json=payload)
        self.assertEqual(result.status_code, 200, result.text)
        recorded = result.json()
        self.assertEqual(recorded['status'], 'unknown')
        self.assertEqual(recorded['workflow']['7']['inputs']['seed'], 2**64 - 1)
        self.assertEqual(recorded['workflow']['4']['inputs']['text'], payload['prompt'])
        sent = remote.post.call_args.kwargs['json']
        self.assertEqual(sent['prompt_id'], payload['request_id'])
        self.assertEqual(sent['prompt'], recorded['workflow'])
        self.assertEqual(
            [item['role'] for item in recorded['component_metadata']],
            ['diffusion_model', 'text_encoder', 'vae'],
        )
        with patch.object(
            self.host, 'http_client', side_effect=AssertionError('unexpected replay')
        ):
            replay = self.client.post('/api/krea2/generate', json=payload)
            conflict = self.client.post('/api/krea2/generate', json=payload | {'prompt': 'changed'})
        self.assertEqual(replay.json(), recorded)
        self.assertEqual(conflict.status_code, 409)
        remote.post.assert_awaited_once()

    def test_missing_component_missing_node_and_offline_never_dispatch(self):
        missing_component = definitions()
        missing_component['CLIPLoader']['input']['required']['clip_name'] = [[]]
        missing_node = definitions()
        missing_node.pop('ConditioningZeroOut')
        offline = test_flux_catalog.remote_for({})
        offline.get.side_effect = httpx.ConnectError('offline')
        for remote, status in (
            (test_flux_catalog.remote_for(missing_component), 422),
            (test_flux_catalog.remote_for(missing_node), 422),
            (offline, 503),
        ):
            payload = self.request()
            with patch.object(self.host, 'http_client', return_value=remote):
                result = self.client.post('/api/krea2/generate', json=payload)
            self.assertEqual(result.status_code, status, result.text)
            self.assertEqual(jobs.get(self.db, payload['request_id'])['status'], 'failed')
            remote.post.assert_not_awaited()

    def test_invalid_generation_and_revisioned_draft_are_read_only_to_engine(self):
        payload = self.request()
        draft_payload = {key: value for key, value in payload.items() if key != 'request_id'}
        with patch.object(
            self.host, 'http_client', side_effect=AssertionError('unexpected engine call')
        ):
            for invalid in ({'width': 1536}, {'seed': 2**64 - 1}, {'prompt': '  '}, {'cfg': 7}):
                result = self.client.post('/api/krea2/generate', json=payload | invalid)
                self.assertEqual(result.status_code, 422)
            saved = self.client.post('/api/krea2/drafts', json=draft_payload).json()
            path = '/api/krea2/drafts/' + saved['id']
            new = self.client.put(path, json=draft_payload | {'revision': 1, 'prompt': 'Updated'})
            conflict = self.client.put(
                path, json=draft_payload | {'revision': 1, 'prompt': 'Stale'}
            )
            self.assertEqual(new.status_code, 200, new.text)
            self.assertEqual(conflict.status_code, 409)
            self.assertEqual(self.client.get('/api/krea2/drafts').json(), [new.json()])
        self.assertEqual(jobs.list_all(self.db), [])
