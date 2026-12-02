"""Observable dispatch behavior through the public generation endpoints."""

import asyncio
from contextlib import ExitStack
import hashlib
from pathlib import Path
import json
import tempfile
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from backend import (
    compute_lease,
    flux_extensions,
    flux_observation,
    jobs,
    runtime_metadata,
    test_api,
    test_flux_catalog,
    test_flux_extensions,
    test_flux_workflows,
    test_krea2_api,
    test_submissions,
)
from scripts.browser_fixture import ENGINE as BROWSER_ENGINE, fixture

ENGINE = test_flux_catalog.ENGINE
ALTERNATE_ENGINE = 'http://127.0.0.1:8199'
BASELINE = Path(__file__).resolve().parents[1] / 'docs/validation/prompt-dispatch-20261203.json'
CASES = (
    'success',
    'rejected_json',
    'rejected_text',
    'invalid_receipt',
    'lost_response',
    'training_before_dispatch',
    'engine_changed',
)


class DispatchTests(TestCase):
    setUp = test_api.ApiTests.setUp
    tearDown = test_api.ApiTests.tearDown

    def route(self, family):
        self.host.ROOT = self.db.parent
        self.client.put('/api/settings', json=dict(comfy_url=ENGINE)).raise_for_status()
        if family == 'checkpoint':
            case = test_submissions.SubmissionTests
            return '/api/generate', case.payload(self), case.remote(self)
        if family == 'flux':
            case = test_flux_workflows.FluxWorkflowTests
            return '/api/flux/generate', case.body(self), case.remote(self)
        if family == 'krea2':
            case = test_krea2_api.Krea2ApiTests
            remote = test_flux_catalog.remote_for(test_krea2_api.definitions())
            return '/api/krea2/generate', case.request(self), remote
        case = test_flux_extensions.FluxExtensionTests
        return '/api/flux/extensions/generate', case.body(self, image=True), case.remote(self)

    def observe(self, family, outcome):
        path, body, remote = self.route(family)
        original_post = remote.post.side_effect
        uid = body['request_id']
        capture = runtime_metadata.capture

        async def post(url, **kwargs):
            if url.endswith('/upload/image'):
                return await original_post(url, **kwargs)
            request = httpx.Request('POST', url)
            if outcome == 'lost_response':
                raise httpx.ReadTimeout('reply lost', request=request)
            if outcome == 'rejected_json':
                return httpx.Response(
                    400, json=dict(error='synthetic rejection', node_errors={}), request=request
                )
            if outcome == 'rejected_text':
                return httpx.Response(400, text='synthetic plain text rejection', request=request)
            prompt_id = {'invalid_receipt': 'invalid UUID', 'numeric_receipt': 42}.get(outcome, uid)
            return httpx.Response(200, json=dict(prompt_id=prompt_id), request=request)

        async def after_preflight(client, job):
            observation = await capture(client, job)
            if outcome == 'training_before_dispatch':
                stack.enter_context(
                    compute_lease.Reservation(self.host.ROOT, 'training', 'fixture')
                )
            if outcome == 'engine_changed':
                self.client.put(
                    '/api/settings', json=dict(comfy_url=ALTERNATE_ENGINE)
                ).raise_for_status()
            return observation

        remote.post.side_effect = post
        with ExitStack() as stack:
            stack.enter_context(patch.object(self.host, 'http_client', return_value=remote))
            stack.enter_context(
                patch.object(runtime_metadata, 'capture', side_effect=after_preflight)
            )
            response = self.client.post(path, json=body)
            job = jobs.get(self.db, uid)
            if outcome in ('lost_response', 'invalid_receipt', 'numeric_receipt'):
                self.assertEqual(self.client.post(path, json=body).json(), job)
                self.assertEqual(
                    self.client.post(path, json=body | dict(prompt='changed')).status_code, 409
                )
        requests = [call.args[0] for call in remote.post.await_args_list]
        if prompt := next(
            (call for call in remote.post.await_args_list if call.args[0].endswith('/prompt')), None
        ):
            self.assertEqual(
                prompt.kwargs['json'],
                dict(
                    prompt=job['workflow'],
                    prompt_id=uid,
                    client_id=uid,
                    extra_data=dict(model_atelier_job_id=uid),
                ),
            )
        detail = response.json().get('detail')
        if isinstance(detail, dict):
            self.assertEqual(detail.pop('job_id'), uid)
        return dict(
            http_status=response.status_code,
            detail=detail,
            job_status=job['status'],
            job_error=job.get('error'),
            failure_info=job.get('failure_info'),
            upstream_error=job.get('upstream_error'),
            has_receipt=bool(job.get('submission')),
            posts=requests,
        )

    def test_matches_baseline_http_states_and_dispatch_counts(self):
        baseline = json.loads(BASELINE.read_text(encoding='utf-8'))['cases']
        for family, cases in baseline.items():
            for outcome, expected in cases.items():
                with self.subTest(family=family, outcome=outcome):
                    self.assertEqual(self.observe(family, outcome), expected)

    def test_numeric_receipt_leaves_original_request_unknown(self):
        for family in ('checkpoint', 'flux', 'krea2'):
            with self.subTest(family=family):
                result = self.observe(family, 'numeric_receipt')
                self.assertEqual(result['http_status'], 200)
                self.assertEqual(result['job_status'], 'unknown')
                self.assertEqual(result['posts'], [ENGINE + '/prompt'])

    def test_parallel_same_uuid_dispatches_once_and_stale_receipt_cannot_win(self):
        for family in ('checkpoint', 'flux', 'krea2'):
            with self.subTest(family=family):
                path, body, remote = self.route(family)
                uid = body['request_id']

                async def exercise():
                    entered = asyncio.Event()
                    release = asyncio.Event()

                    async def post(url, **kwargs):
                        entered.set()
                        await release.wait()
                        return httpx.Response(
                            200, json=dict(prompt_id=uid), request=httpx.Request('POST', url)
                        )

                    remote.post.side_effect = post
                    transport = httpx.ASGITransport(app=self.app, client=('127.0.0.1', 50000))
                    async with httpx.AsyncClient(
                        transport=transport, base_url='http://127.0.0.1:8000'
                    ) as client:
                        first = asyncio.create_task(client.post(path, json=body))
                        await asyncio.wait_for(entered.wait(), timeout=3)
                        second = asyncio.create_task(client.post(path, json=body))
                        await asyncio.sleep(0)
                        try:
                            self.assertFalse(second.done())
                            newer = jobs.update(self.db, uid, status='stopped')
                        finally:
                            release.set()
                        results = await asyncio.wait_for(asyncio.gather(first, second), timeout=3)
                        for response in results:
                            self.assertEqual(response.status_code, 200, response.text)
                            self.assertEqual(response.json()['status'], 'stopped')
                            self.assertEqual(response.json()['revision'], newer['revision'])
                        remote.post.assert_awaited_once()

                with patch.object(self.host, 'http_client', return_value=remote):
                    asyncio.run(exercise())

    def test_engine_accepted_before_lost_response_reconciles_against_original_engine(self):
        path, body, remote = self.route('krea2')
        uid = body['request_id']
        received = {}

        async def post(url, **kwargs):
            received.update(kwargs['json'])
            raise httpx.ReadTimeout(
                'response lost after acceptance', request=httpx.Request('POST', url)
            )

        remote.post.side_effect = post
        with patch.object(self.host, 'http_client', return_value=remote):
            job = self.client.post(path, json=body).raise_for_status().json()
            self.assertEqual(job['status'], 'unknown')
            self.assertEqual(received['prompt_id'], uid)
            self.client.put(
                '/api/settings', json=dict(comfy_url=ALTERNATE_ENGINE)
            ).raise_for_status()
            self.assertEqual(self.client.post(path, json=body).json(), job)

            def history(url, **kwargs):
                self.assertTrue(url.startswith(ENGINE + '/'))
                return httpx.Response(
                    200,
                    json={uid: {'status': {'completed': True, 'status_str': 'success'}}},
                    request=httpx.Request('GET', url),
                )

            remote.get.side_effect = history
            recovered = self.client.post('/api/jobs/' + uid + '/refresh').raise_for_status().json()
            self.assertEqual(recovered['engine_url'], ENGINE)
            self.assertEqual(recovered['status'], 'completed')
            remote.post.assert_awaited_once()


class DispatchRestorationTests(TestCase):
    def test_generate_import_and_restore_all_families_after_engine_disconnect(self):
        with tempfile.TemporaryDirectory() as root:
            with TestClient(
                fixture(Path(root)),
                base_url='http://127.0.0.1:8000',
                client=('127.0.0.1', 50000),
            ) as client:
                source = client.post('/qa/flux-extensions').raise_for_status().json()
                common = dict(engine_url=BROWSER_ENGINE, seed='18446744073709551615')
                flux = flux_observation.SETTINGS | common
                flows = (
                    (
                        '',
                        'generate',
                        common
                        | dict(checkpoint='demo.safetensors', title='Test', prompt='An image'),
                    ),
                    ('flux/', 'generate', flux),
                    ('krea2/', 'generate', common | dict(prompt='A still life')),
                    (
                        'flux/',
                        'extensions/generate',
                        flux
                        | dict(
                            workflow_id=flux_extensions.IMAGE_ID,
                            image_asset_id=source['asset_id'],
                            denoise=0.6,
                            reference_resize='fit',
                        ),
                    ),
                )
                saved = []
                for prefix, generate, settings in flows:
                    uid = str(uuid4())
                    job_url = '/api/jobs/' + uid
                    if prefix == 'krea2/':
                        client.post('/qa/krea2').raise_for_status()
                    response = client.post(
                        '/api/' + prefix + generate, json=settings | dict(request_id=uid)
                    )
                    if prefix == 'krea2/':
                        client.post('/qa/krea2?enabled=false').raise_for_status()
                    self.assertEqual(response.status_code, 200, response.text)
                    job = response.json()
                    self.assertEqual(job['status'], 'queued')
                    self.assertEqual(
                        client.post(job_url + '/refresh').json()['status'], 'completed'
                    )
                    artwork = (
                        client.post(job_url + '/artworks').raise_for_status().json()['imported'][0]
                    )
                    saved.append((prefix, job, artwork))

                audit = client.get('/qa/engine-audit').json()
                uploads = [item for item in audit if item['path'] == '/upload/image']
                self.assertEqual(len(uploads), 1)
                self.assertEqual(
                    [item['job_id'] for item in audit if item['path'] == '/prompt'],
                    [job['id'] for _, job, _ in saved],
                )
                input_url = '/api/jobs/' + saved[-1][1]['id'] + '/reference-image'
                data = client.get(input_url).raise_for_status().content
                self.assertEqual(hashlib.sha256(data).hexdigest(), uploads[0]['sha256'])
                client.post('/qa/engine/offline').raise_for_status()
                before = client.get('/qa/state').json()['engine_requests']
                for prefix, job, artwork in saved:
                    with self.subTest(workflow=job.get('workflow_id')):
                        self.assertEqual(artwork['engine_url'], BROWSER_ENGINE)
                        self.assertEqual(
                            artwork.get('component_metadata'), job.get('component_metadata')
                        )
                        self.assertEqual(artwork.get('model_metadata'), job.get('model_metadata'))
                        self.assertEqual(
                            client.get('/api/artworks/' + artwork['id'] + '/workflow').json(),
                            job['workflow'],
                        )
                        for kind, uid in (('jobs', job['id']), ('artworks', artwork['id'])):
                            url = f'/api/{prefix}{kind}/{uid}/creation-settings'
                            restored = (
                                client.get(url, params={'result': 'true'}).raise_for_status().json()
                            )
                            self.assertEqual(restored['settings']['engine_url'], BROWSER_ENGINE)
                            self.assertEqual(restored['settings']['seed'], common['seed'])
                self.assertEqual(client.get('/qa/state').json()['engine_requests'], before)
