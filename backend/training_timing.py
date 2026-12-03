"""Bounded elapsed-time measurements for the two separate training processes."""

from contextlib import contextmanager
from time import perf_counter

PREPARE = (
    'environment_check',
    'base_verification',
    'bundle_verification',
    'workspace_copy',
    'workspace_verification',
    'resume_preparation',
)
WORKER = (
    'environment_check',
    'workspace_verification',
    'base_verification',
    'resume_verification',
    'trainer_import',
    'model_load',
    'latent_cache',
    'text_cache',
    'first_update',
    'steady_updates',
    'checkpoint_weights',
    'checkpoint_state',
    'artifact_verification',
)
SAMPLE_LIMIT = 16


class Timing:
    def __init__(self, stages, *, clock=perf_counter):
        self.clock = clock
        self.started = clock()
        self.stages = {
            name: dict(
                status='not_reached',
                started_seconds=None,
                ended_seconds=None,
                elapsed_seconds=None,
                intervals=0,
                samples=[],
            )
            for name in stages
        }

    def elapsed(self):
        return self.clock() - self.started

    def begin(self, name):
        return name, self.elapsed()

    def finish(self, span, *, status='completed', step=None, optimizer_updated=None):
        name, start = span
        end = self.elapsed()
        stage = self.stages[name]
        stage['status'] = status
        if stage['started_seconds'] is None:
            stage['started_seconds'] = start
        stage['ended_seconds'] = end
        stage['elapsed_seconds'] = (stage['elapsed_seconds'] or 0) + end - start
        stage['intervals'] += 1
        if len(stage['samples']) < SAMPLE_LIMIT:
            stage['samples'].append(
                dict(
                    started_seconds=start,
                    ended_seconds=end,
                    elapsed_seconds=end - start,
                    status=status,
                    step=step,
                    optimizer_updated=optimizer_updated,
                )
            )

    @contextmanager
    def measure(self, name, *, step=None):
        span = self.begin(name)
        try:
            yield
        except BaseException:
            self.finish(span, status='interrupted', step=step)
            raise
        else:
            self.finish(span, step=step)

    def snapshot(self, **details):
        def rounded(row):
            return {k: round(v, 6) if isinstance(v, float) else v for k, v in row.items()}

        return rounded(
            dict(
                schema_version=1,
                elapsed_seconds=self.elapsed(),
                stages={
                    name: rounded(stage | dict(samples=[rounded(s) for s in stage['samples']]))
                    for name, stage in self.stages.items()
                },
                **details,
            )
        )
