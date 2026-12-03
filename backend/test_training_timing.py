import unittest

from backend.training_timing import SAMPLE_LIMIT, Timing


class TimingTests(unittest.TestCase):
    def test_disjoint_spans_use_measured_time_and_mark_unreached_and_interrupted(self):
        tick = 100

        def clock():
            return tick

        timing = Timing(('updates', 'save', 'unused'), clock=clock)
        with timing.measure('updates', step=1):
            tick += 2
        tick += 8
        with timing.measure('updates', step=2):
            tick += 3
        with self.assertRaises(ValueError), timing.measure('save', step=2):
            tick += 1
            raise ValueError
        result = timing.snapshot()
        self.assertEqual(result['elapsed_seconds'], 14)
        self.assertEqual(result['stages']['updates']['elapsed_seconds'], 5)
        self.assertEqual(result['stages']['updates']['ended_seconds'], 13)
        self.assertEqual(result['stages']['save']['status'], 'interrupted')
        self.assertIsNone(result['stages']['unused']['elapsed_seconds'])
        self.assertEqual(result['stages']['unused']['status'], 'not_reached')

    def test_samples_are_bounded_while_totals_cover_all_intervals(self):
        timing = Timing(('steady_updates',))
        for step in range(1, SAMPLE_LIMIT + 9):
            timing.finish(timing.begin('steady_updates'), step=step, optimizer_updated=False)
        stage = timing.snapshot()['stages']['steady_updates']
        self.assertEqual(stage['intervals'], SAMPLE_LIMIT + 8)
        self.assertEqual(len(stage['samples']), SAMPLE_LIMIT)
        self.assertEqual(stage['samples'][-1]['step'], SAMPLE_LIMIT)
        self.assertIs(stage['samples'][0]['optimizer_updated'], False)
