"""Measure the native training list against isolated, synthetic run records."""

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import platform
import statistics
import tempfile
import time
from unittest.mock import patch
from uuid import UUID

from fastapi.testclient import TestClient

from backend.main import create_app
from backend.training_runs import run_directory


def measure(root):
    app = create_app(root=root)
    groups = []
    with TestClient(app, base_url='http://127.0.0.1:8000', client=('127.0.0.1', 1)) as client:
        control = app.state.context.training_control
        expected_ids = []
        for number in range(1, 101):
            uid = str(UUID(int=number))
            folder = run_directory(uid, root)
            (folder / 'checkpoints').mkdir(parents=True)
            manifest = dict(
                run_id=uid,
                configuration=dict(label=f'Synthetic run {number}'),
                dataset={},
                base={},
                environment={},
                resume=None,
            )
            raw = json.dumps(manifest).encode()
            manifest_sha = hashlib.sha256(raw).hexdigest()
            (folder / 'manifest.json').write_bytes(raw)
            (folder / 'state.json').write_text(
                json.dumps(dict(status='completed', manifest_sha256=manifest_sha)),
                encoding='utf-8',
            )
            (folder / 'worker.log').write_bytes(b'x' * 65536)
            for name in ('resources', 'artifacts'):
                (folder / (name + '.json')).write_text('{}', encoding='utf-8')
            for step in (16, 32):
                receipt = dict(run_id=uid, manifest_sha256=manifest_sha, step=step)
                (folder / 'checkpoints' / f'step-{step}.json').write_text(
                    json.dumps(receipt), encoding='utf-8'
                )
            control.put('training_run_link:' + uid, dict(run_id=uid, updated_at=f'{number:03}'))
            expected_ids.insert(0, uid)
            if number in (1, 25, 100):
                groups.append(sample(client, expected_ids))
    return groups


def sample(client, expected_ids):
    def fetch():
        start = time.perf_counter()
        response = client.get('/api/training/control')
        elapsed = (time.perf_counter() - start) * 1000
        response.raise_for_status()
        body = response.json()
        if (
            not body['available']
            or [row['run_id'] for row in body['runs']] != expected_ids
            or any(row['status'] != 'completed' for row in body['runs'])
        ):
            raise RuntimeError('Expected the complete native training list in newest-first order.')
        return round(elapsed, 3), hashlib.sha256(response.content).hexdigest()

    samples, fingerprints = zip(*(fetch() for _ in range(5)), strict=True)
    counts = Counter(checkpoints=0, resources=0, artifacts=0, log=0)
    original_open = Path.open

    def watched_open(path, *args, **kwargs):
        if path.parent.name == 'checkpoints' and path.suffix == '.json':
            counts['checkpoints'] += 1
        elif path.name in ('resources.json', 'artifacts.json', 'worker.log'):
            counts['log' if path.name == 'worker.log' else path.stem] += 1
        return original_open(path, *args, **kwargs)

    with patch.object(Path, 'open', watched_open):
        _, observed = fetch()
    if any(fingerprint != observed for fingerprint in fingerprints):
        raise RuntimeError('List responses changed between requests.')
    return dict(
        count=len(expected_ids),
        milliseconds=samples,
        median_ms=statistics.median(samples),
        response_sha256=observed,
        detail_file_opens=dict(counts),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='atelier-training-list-') as temporary:
        groups = measure(Path(temporary))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(
            dict(system=platform.platform(), python=platform.python_version(), groups=groups),
            indent=2,
        )
        + '\n',
        encoding='utf-8',
    )
    for group in groups:
        print(group['count'], group['median_ms'], 'ms', group['detail_file_opens'])


if __name__ == '__main__':
    main()
