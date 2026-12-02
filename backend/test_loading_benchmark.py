"""The cold/warm comparison keeps graph changes and cache evidence explicit."""

import unittest
from copy import deepcopy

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
            cache_evidence(graph, [], 'job'),
            {'reported': False, 'cached_nodes': {}, 'engine_seconds': None},
        )
        events = [
            ('execution_start', {'prompt_id': 'job', 'timestamp': 1000}),
            ('execution_cached', {'prompt_id': 'another', 'nodes': ['7']}),
            ('execution_cached', {'prompt_id': 'job', 'nodes': ['1', '4']}),
            ('execution_success', {'prompt_id': 'job', 'timestamp': 2500}),
        ]
        self.assertEqual(
            cache_evidence(graph, events, 'job'),
            {
                'reported': True,
                'cached_nodes': {'1': 'UNETLoader', '4': 'CLIPTextEncode'},
                'engine_seconds': 1.5,
            },
        )
