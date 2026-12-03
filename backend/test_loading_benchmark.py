"""The cold/warm comparison keeps graph changes and cache evidence explicit."""

import unittest
from copy import deepcopy
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from PIL import Image

from scripts import benchmark_loading
from scripts.benchmark_loading import cache_evidence, workflow


class LoadingBenchmarkTests(unittest.TestCase):
    def test_seed_control_changes_only_the_sampler_input(self):
        for family, expected_size in (('krea2', (1024, 1024)), ('flux', (512, 512))):
            with self.subTest(family=family):
                original, size, seed = workflow(family, 0, family)
                self.assertEqual(size, expected_size)
                self.assertEqual(workflow(family, 0, family), (original, size, seed))
                expected = deepcopy(original)
                next_seed = int(seed) + 1
                expected['7']['inputs']['seed'] = next_seed
                self.assertEqual(workflow(family, 1, family), (expected, size, str(next_seed)))

    def test_cache_evidence_keeps_uncounted_events_unknown_and_names_cached_nodes(self):
        graph, _, _ = workflow('flux', 0, 'flux')
        self.assertEqual(
            cache_evidence(graph, {}, 'job'),
            {'reported': False, 'cached_nodes': {}, 'engine_seconds': None},
        )
        events = [
            ['execution_start', {'prompt_id': 'job', 'timestamp': 1000}],
            ['execution_cached', {'prompt_id': 'another', 'nodes': ['7']}],
            ['execution_cached', {'prompt_id': 'job', 'nodes': ['1', '4']}],
            ['execution_success', {'prompt_id': 'job', 'timestamp': 2500}],
        ]
        status = dict(completed=True, status_str='success', messages=events)
        self.assertEqual(
            cache_evidence(graph, status, 'job'),
            {
                'reported': True,
                'cached_nodes': {'1': 'UNETLoader', '4': 'CLIPTextEncode'},
                'engine_seconds': 1.5,
            },
        )
        for invalid in (
            events + [events[-1]],
            list(reversed(events)),
            [*events[:-1], ['execution_success', {'prompt_id': 'job', 'timestamp': 999}]],
            [*events[:-1], ['execution_success', {'prompt_id': 'job', 'timestamp': True}]],
        ):
            with self.subTest(messages=invalid):
                result = cache_evidence(graph, status | dict(messages=invalid), 'job')
                self.assertIsNone(result['engine_seconds'])
                self.assertTrue(result['reported'])

    def test_wall_time_ends_before_hashing_and_saving_the_decoded_image(self):
        tick = 0
        buffer = BytesIO()
        Image.new('RGB', (1, 1)).save(buffer, format='PNG')
        graph = {'9': {'class_type': 'SaveImage', 'inputs': {}}}
        status = dict(status_str='success', completed=True, messages=[])
        history = dict(
            status=status,
            prompt=[None, None, graph],
            outputs={'9': {'images': [{'filename': 'tiny.png'}]}},
        )

        def respond(request):
            nonlocal tick
            if request.url.path == '/prompt':
                return httpx.Response(200, json={'prompt_id': 'test-job'})
            if request.url.path == '/history/test-job':
                return httpx.Response(200, json={'test-job': history})
            self.assertEqual(request.url.path, '/view')
            tick += 0.125
            return httpx.Response(200, content=buffer.getvalue())

        sha256 = benchmark_loading.hashlib.sha256

        def slow_hash(data):
            nonlocal tick
            tick += 1
            return sha256(data)

        resources = dict(ram_used_bytes=0, vram_used_bytes=0, engine_tree_rss_bytes=0)
        with (
            TemporaryDirectory() as directory,
            httpx.Client(
                base_url='http://benchmark.test', transport=httpx.MockTransport(respond)
            ) as client,
            patch.object(benchmark_loading, 'sample_model', return_value=resources),
            patch.object(benchmark_loading, 'time', SimpleNamespace(perf_counter=lambda: tick)),
            patch.object(benchmark_loading, 'hashlib', SimpleNamespace(sha256=slow_hash)),
        ):
            folder = Path(directory)
            log = folder / 'log'
            log.touch()
            result = benchmark_loading.generate_case(
                client, None, folder / 'case', graph, (1, 1), '0', log
            )
            self.assertEqual(result['wall_seconds'], 0.125)
            self.assertEqual(result['status'], 'completed')
            self.assertEqual((folder / 'case' / 'result.png').read_bytes(), buffer.getvalue())
