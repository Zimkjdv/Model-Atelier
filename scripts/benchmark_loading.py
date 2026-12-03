"""Measure platform startup or fixed local model loading in isolated processes."""

import argparse
import hashlib
import json
import math
import os
import platform
import socket
import statistics
import subprocess
import sys
import time
import timeit
from contextlib import contextmanager
from io import BytesIO
from pathlib import Path
from uuid import uuid4

import httpx
import psutil
from PIL import Image

from backend import (
    compute_lease,
    flux_observation,
    flux_workflows,
    job_measurements,
    krea2_workflows,
    template_context,
)
from scripts import verify_flux_runtime
from scripts.verify_krea2_runtime import (
    COMFY,
    read,
    sample,
    verify_components,
    verify_nodes,
    write_json,
)

ROOT = Path(__file__).resolve().parents[1]


def free_port(port):
    with socket.socket() as listener:
        if os.name == 'nt':
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        listener.bind(('127.0.0.1', port))
        return listener.getsockname()[1]


@contextmanager
def own_process(arguments, cwd, log, *, environment=None):
    with log.open('wb') as stream:
        process = subprocess.Popen(
            arguments,
            cwd=cwd,
            env=environment,
            stdout=stream,
            stderr=subprocess.STDOUT,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0),
        )
        try:
            yield process
        finally:
            if process.poll() is None:
                try:
                    children = psutil.Process(process.pid).children(recursive=True)
                except psutil.NoSuchProcess:
                    children = []
                for child in reversed(children):
                    try:
                        child.terminate()
                    except psutil.NoSuchProcess:
                        pass
                _, alive = psutil.wait_procs(children, timeout=8)
                for child in alive:
                    try:
                        child.kill()
                    except psutil.NoSuchProcess:
                        pass
                if psutil.wait_procs(alive, timeout=5)[1]:
                    raise RuntimeError('An isolated benchmark child did not stop')
                if process.poll() is None:
                    process.terminate()
                process.wait(timeout=10)


def wait_ready(client, process, path, *, timeout=90):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f'Isolated process exited before {path}: {process.returncode}')
        try:
            response = client.get(path, timeout=0.5)
        except httpx.TransportError:
            pass
        else:
            if response.is_success:
                return response.json()
        time.sleep(0.025)
    raise RuntimeError(f'Isolated process did not make {path} available')


def observations(samples):
    return {'samples_ms': samples, 'median_ms': statistics.median(samples)}


def benchmark_platform(output):
    import_program = """
import json, sys, time
started = time.perf_counter()
from backend.main import app
elapsed = (time.perf_counter() - started) * 1000
print(json.dumps(dict(ms=round(elapsed, 3), routes=len(app.routes), torch_imported='torch' in sys.modules)))
"""
    imports = []
    starts = []
    for _ in range(5):
        result = subprocess.check_output(
            [sys.executable, '-B', '-c', import_program],
            cwd=ROOT,
            text=True,
            timeout=30,
        )
        imports.append(json.loads(result))
    for number in range(1, 6):
        port = free_port(0)
        environment = dict(os.environ, ATELIER_NATIVE_DATA=str(output / f'data-{number}'))
        started = time.perf_counter()
        with (
            own_process(
                [
                    sys.executable,
                    '-B',
                    '-m',
                    'uvicorn',
                    'backend.main:app',
                    '--host',
                    '127.0.0.1',
                    '--port',
                    str(port),
                    '--no-proxy-headers',
                    '--timeout-graceful-shutdown',
                    '5',
                ],
                ROOT,
                output / f'uvicorn-{number}.log',
                environment=environment,
            ) as process,
            httpx.Client(base_url=f'http://127.0.0.1:{port}', trust_env=False) as client,
        ):
            if wait_ready(client, process, '/api/health', timeout=30) != {'status': 'ok'}:
                raise RuntimeError('Unexpected platform health response')
            starts.append(round((time.perf_counter() - started) * 1000, 3))

    recipes = {}
    for name in ('krea2', 'animagine', 'style-reference', 'flux'):
        selection = {'template_id': name, 'template_version': 1}
        template_context.recipe(selection)
        times = timeit.repeat(
            lambda selection=selection: template_context.recipe(selection),
            repeat=5,
            number=30,
        )
        recipes[name] = observations([round(seconds * 1000 / 30, 4) for seconds in times])
    return {
        'os': platform.platform(),
        'python': platform.python_version(),
        'import_backend': observations([row['ms'] for row in imports]),
        'import_details': imports,
        'startup_to_health': observations(starts),
        'recipe_ms_per_call': recipes,
        'repetitions_per_recipe_group': 30,
    }


def workflow(family, offset, prefix):
    if family == 'krea2':
        settings = krea2_workflows.PLAN['generation']
        width, height = settings['sizes'][0]
        seed = int(settings['seed']) + offset
        graph = krea2_workflows.build_workflow(settings['prompt'], seed, width, height, prefix)
    else:
        settings = flux_observation.SETTINGS
        width, height = settings['width'], settings['height']
        seed = int(settings['seed']) + offset
        graph = flux_workflows.build(flux_workflows.Input(**(settings | {'seed': str(seed)})))
        graph['9']['inputs']['filename_prefix'] = prefix
    return graph, (width, height), str(seed)


def cache_evidence(graph, status, prompt_id):
    messages = status.get('messages')
    cached_events = [
        row[1]
        for row in (messages if isinstance(messages, list) else [])
        if isinstance(row, list)
        and len(row) == 2
        and row[0] == 'execution_cached'
        and isinstance(row[1], dict)
        and row[1].get('prompt_id') == prompt_id
        and isinstance(row[1].get('nodes'), list)
    ]
    cached = {str(node) for event in cached_events for node in event['nodes']}
    times = job_measurements.engine_timing(
        dict(status='completed', prompt_id=prompt_id, history=dict(status=status))
    )
    return {
        'reported': bool(cached_events),
        'cached_nodes': {node: graph[node]['class_type'] for node in graph if node in cached},
        'engine_seconds': (times['end'] - times['start']) / 1000 if times is not None else None,
    }


def sample_model(client, elapsed, process):
    observed = sample(client, elapsed)
    owner = psutil.Process(process.pid)
    observed['engine_tree_rss_bytes'] = sum(
        item.memory_info().rss for item in [owner, *owner.children(recursive=True)]
    )
    return observed


def generate_case(client, process, output, graph, size, seed, log):
    output.mkdir()
    write_json(output / 'workflow.json', graph)
    log_start = log.stat().st_size
    samples = [sample_model(client, 0, process)]
    result = {'size': size, 'seed': seed, 'status': 'starting', 'samples': samples}
    started = time.perf_counter()
    try:
        prompt_id = (
            client.post('/prompt', json={'prompt': graph}, timeout=30)
            .raise_for_status()
            .json()['prompt_id']
        )
        result.update(prompt_id=prompt_id, status='submitted')
        print(f'{output.name}: submitted {prompt_id}', flush=True)
        next_sample = 0
        while (elapsed := time.perf_counter() - started) < 420:
            if elapsed >= next_sample:
                samples.append(sample_model(client, elapsed, process))
                next_sample = elapsed + 2
            entry = read(client, '/history/' + prompt_id).get(prompt_id)
            if entry:
                break
            time.sleep(0.2)
        else:
            raise RuntimeError('Timed out waiting for the recorded prompt ID')
        result['history_status'] = entry['status']
        if entry['status']['status_str'] != 'success' or not entry['status']['completed']:
            raise RuntimeError('ComfyUI reported an unsuccessful prompt; see result and engine log')
        if entry['prompt'][2] != graph:
            raise RuntimeError('Recorded workflow differs from the submitted graph')
        (image,) = entry['outputs']['9']['images']
        data = client.get('/view', params=image).raise_for_status().content
        with Image.open(BytesIO(data)) as opened:
            if opened.format != 'PNG' or opened.size != size:
                raise RuntimeError(f'Unexpected image {opened.format} {opened.size}')
            opened.load()
            result['wall_seconds'] = round(time.perf_counter() - started, 3)
            result['pixel_sha256'] = hashlib.sha256(opened.tobytes()).hexdigest()
        (output / 'result.png').write_bytes(data)
        result.update(cache_evidence(graph, entry['status'], prompt_id))
        result.update(status='completed', png_sha256=hashlib.sha256(data).hexdigest())
    except Exception as exc:
        result.update(status='failed', error=str(exc))
        raise
    finally:
        if 'wall_seconds' not in result:
            result['wall_seconds'] = round(time.perf_counter() - started, 3)
        for name in ('ram_used_bytes', 'vram_used_bytes', 'engine_tree_rss_bytes'):
            result[f'peak_{name}'] = max(point[name] for point in samples)
        with log.open('rb') as stream:
            stream.seek(log_start)
            (output / 'engine.log').write_bytes(stream.read())
        write_json(output / 'result.json', result)
    print(
        f'{output.name}: {result["wall_seconds"]}s, {len(result["cached_nodes"])} cached nodes',
        flush=True,
    )
    return result


def benchmark_models(output, first, inactive_headroom=None):
    verify_flux_runtime.ensure_engine_stopped()
    if (COMFY / 'extra_model_paths.yaml').is_file():
        raise RuntimeError("ComfyUI's implicit extra model paths could shadow the verified weights")
    executable = COMFY / ('.venv/Scripts/python.exe' if os.name == 'nt' else '.venv/bin/python')
    if not executable.is_file():
        raise RuntimeError('Managed ComfyUI Python is required')
    second = 'flux' if first == 'krea2' else 'krea2'
    order = (
        ('cold', first, 0),
        ('warm_repeat', first, 0),
        ('warm_seed_change', first, 1),
        ('switch', second, 0),
        ('switch_repeat', second, 0),
        ('switch_seed_change', second, 1),
        ('switch_back', first, 2),
        ('return_to_second', second, 2),
    )
    with compute_lease.Reservation(ROOT, 'inference', output.name):
        print('Verifying seven local weight hashes.', flush=True)
        krea_weights = verify_components(krea2_workflows.PLAN)
        flux_weights = verify_flux_runtime.preparation(verify=True)
        if not flux_weights['current_files_verified'] or any(
            row['installation_locked'] for row in flux_weights['components']
        ):
            raise RuntimeError('All FLUX weights must pass SHA256 and have no installer lock')
        verify_flux_runtime.ensure_engine_stopped()
        revision = verify_flux_runtime.source_snapshot(ROOT)['comfy_commit']
        if not revision:
            raise RuntimeError('Cannot establish the ComfyUI revision')
        port = free_port(0)
        command = [
            str(executable),
            '-B',
            'main.py',
            '--listen',
            '127.0.0.1',
            '--port',
            str(port),
            '--disable-auto-launch',
            '--disable-api-nodes',
            '--disable-all-custom-nodes',
        ]
        active_headroom = min(10.0, max(2.0, psutil.virtual_memory().total / 2**30 * 0.10))
        if inactive_headroom is not None:
            if not math.isfinite(inactive_headroom) or inactive_headroom < active_headroom:
                raise ValueError('Inactive headroom must be at least the default active headroom')
            command.extend(['--cache-ram', str(active_headroom), str(inactive_headroom)])
        for directory in ('input', 'output', 'temp', 'user'):
            path = output / directory
            path.mkdir()
            command.extend([f'--{directory}-directory', str(path)])
        environment = dict(os.environ, PYTHONUTF8='1', HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1')
        for key in ('HF_TOKEN', 'HUGGING_FACE_HUB_TOKEN'):
            environment.pop(key, None)
        log = output / 'comfy.log'
        results = []
        with (
            own_process(command, COMFY, log, environment=environment) as process,
            httpx.Client(
                base_url=f'http://127.0.0.1:{port}', timeout=20, trust_env=False
            ) as client,
        ):
            stats = wait_ready(client, process, '/system_stats', timeout=120)
            if stats['devices'][0]['type'] != 'cuda':
                raise RuntimeError('CUDA is required for the model benchmark')
            plan = {
                'comfy_revision': revision,
                'stats': stats,
                'krea_weights': krea_weights,
                'flux_weights': flux_weights['components'],
                'startup_arguments': command[2:],
                'cache_ram_override_gib': [active_headroom, inactive_headroom]
                if inactive_headroom is not None
                else None,
                'filesystem_cache': 'Unknown; weights read for verification before startup',
            }
            write_json(output / 'environment.json', plan)
            for family in (first, second):
                graph, _, _ = workflow(family, 0, family)
                verify_nodes(client, graph)
            for step, family, offset in order:
                graph, size, seed = workflow(family, offset, family)
                case = output / (step + '-' + family)
                results.append(
                    dict(
                        step=step,
                        family=family,
                        **generate_case(client, process, case, graph, size, seed, log),
                    )
                )
    return plan | {'cases': results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=('platform', 'models'))
    parser.add_argument('--first', choices=('krea2', 'flux'), default='krea2')
    parser.add_argument(
        '--inactive-headroom-gib',
        type=float,
        help='Experiment in the isolated engine while keeping its default active cache headroom',
    )
    args = parser.parse_args()
    output = ROOT / 'runtime/o20' / f'{args.mode}-{uuid4()}'
    output.mkdir(parents=True)
    print('O20 record: ' + str(output), flush=True)
    report = (
        benchmark_platform(output)
        if args.mode == 'platform'
        else benchmark_models(output, args.first, args.inactive_headroom_gib)
    )
    write_json(output / 'report.json', report)
    if args.mode == 'platform':
        print(json.dumps(report, indent=2), flush=True)


if __name__ == '__main__':
    main()
