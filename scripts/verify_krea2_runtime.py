"""Check the fixed Krea 2 baseline against an isolated local ComfyUI."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time
from uuid import uuid4

import httpx
from PIL import Image

from backend import compute_lease

ROOT = Path(__file__).resolve().parents[1]
COMFY = ROOT / 'runtime/ComfyUI'
PLAN = ROOT / 'models/krea2-turbo-plan.json'


def read(client, path, **kwargs):
    return client.get(path, **kwargs).raise_for_status().json()


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def build_workflow(plan, width, height, prefix):
    settings = plan['generation']
    unet, clip, vae = (Path(row['path']).name for row in plan['components'])
    nodes = [
        ('UNETLoader', dict(unet_name=unet, weight_dtype='default')),
        ('CLIPLoader', dict(clip_name=clip, type='krea2', device='default')),
        ('VAELoader', dict(vae_name=vae)),
        ('CLIPTextEncode', dict(clip=['2', 0], text=settings['prompt'])),
        ('ConditioningZeroOut', dict(conditioning=['4', 0])),
        ('EmptyLatentImage', dict(width=width, height=height, batch_size=1)),
        (
            'KSampler',
            dict(
                model=['1', 0],
                positive=['4', 0],
                negative=['5', 0],
                latent_image=['6', 0],
                seed=int(settings['seed']),
                steps=settings['steps'],
                cfg=settings['cfg'],
                sampler_name=settings['sampler_name'],
                scheduler=settings['scheduler'],
                denoise=1,
            ),
        ),
        ('VAEDecode', dict(samples=['7', 0], vae=['3', 0])),
        ('SaveImage', dict(images=['8', 0], filename_prefix=prefix)),
    ]
    return {
        str(index): dict(class_type=node_type, inputs=inputs)
        for index, (node_type, inputs) in enumerate(nodes, 1)
    }


def verify_components(plan):
    files = []
    for row in plan['components']:
        path = COMFY / 'models' / row['path']
        if not path.is_file() or path.stat().st_size != row['size_bytes']:
            raise RuntimeError(f'Missing weight or unexpected file size: {path}')
        with path.open('rb') as stream:
            digest = hashlib.file_digest(stream, 'sha256').hexdigest()
        if digest != row['sha256']:
            raise RuntimeError(f'SHA256 mismatch: {path}')
        files.append(dict(row))
    return files


def verify_nodes(client, workflow):
    schema = {}
    for node in workflow.values():
        name = node['class_type']
        info = read(client, f'/object_info/{name}').get(name)
        if info is None:
            raise RuntimeError(f'Missing ComfyUI node: {name}')
        schema[name] = info
        required = info['input'].get('required', {})
        supported = required | info['input'].get('optional', {})
        missing = required.keys() - node['inputs'].keys()
        extra = node['inputs'].keys() - supported.keys()
        if missing or extra:
            raise RuntimeError(f'{name}: missing inputs {sorted(missing)}, extra {sorted(extra)}')
        for key, value in node['inputs'].items():
            choices = supported[key][0]
            if isinstance(choices, list) and value not in choices:
                raise RuntimeError(f'{name}.{key}: required option not exposed: {value!r}')
    return schema


def sample(client, elapsed):
    stats = read(client, '/system_stats')
    device = stats['devices'][0]
    return dict(
        elapsed_seconds=round(elapsed, 3),
        ram_used_bytes=stats['system']['ram_total'] - stats['system']['ram_free'],
        vram_used_bytes=device['vram_total'] - device['vram_free'],
    )


def generate(client, output, workflow, width, height):
    write_json(output / 'workflow.json', workflow)
    start = time.monotonic()
    samples = []
    result = dict(status='starting', width=width, height=height, samples=samples)
    try:
        samples.append(sample(client, 0))
        response = client.post('/prompt', json={'prompt': workflow}, timeout=30)
        if response.is_error:
            raise RuntimeError(f'ComfyUI rejected the workflow: {response.text}')
        prompt_id = response.json()['prompt_id']
        result.update(prompt_id=prompt_id, status='submitted')
        print(f'{width}x{height}: {prompt_id}', flush=True)
        while (elapsed := time.monotonic() - start) < 1200:
            samples.append(sample(client, elapsed))
            entry = read(client, f'/history/{prompt_id}').get(prompt_id)
            if entry:
                break
            time.sleep(2)
        else:
            raise RuntimeError(
                'ComfyUI history timed out; inspect the saved prompt ID before retrying'
            )
        result['history_status'] = entry['status']
        if not entry['status']['completed'] or entry['status']['status_str'] != 'success':
            raise RuntimeError('ComfyUI execution failed; see the recorded history status')
        images = entry['outputs']['9']['images']
        if len(images) != 1:
            raise RuntimeError('Expected one saved image')
        data = client.get('/view', params=images[0]).raise_for_status().content
        image = output / 'result.png'
        image.write_bytes(data)
        with Image.open(image) as opened:
            if opened.format != 'PNG' or opened.size != (width, height):
                raise RuntimeError(f'Unexpected output: {opened.format}, {opened.size}')
            opened.load()
        result.update(status='completed', sha256=hashlib.sha256(data).hexdigest())
    except (OSError, RuntimeError, httpx.HTTPError, ValueError, KeyError) as exc:
        result.update(status='failed', error=str(exc))
        raise
    finally:
        result['elapsed_seconds'] = round(time.monotonic() - start, 3)
        write_json(output / 'result.json', result)
    print(f'{width}x{height}: completed in {result["elapsed_seconds"]}s', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8196)
    parser.add_argument('--run', action='store_true', help='Submit the fixed generation cases')
    args = parser.parse_args()
    plan = json.loads(PLAN.read_text(encoding='utf-8'))
    run_id = str(uuid4())
    with httpx.Client(
        base_url=f'http://127.0.0.1:{args.port}', timeout=10, trust_env=False
    ) as client:
        stats = read(client, '/system_stats')
        if stats['devices'][0]['type'] != 'cuda':
            raise RuntimeError('The baseline requires a CUDA device')
        weights = verify_components(plan)
        schema = verify_nodes(client, build_workflow(plan, 1024, 1024, 'k01'))
        print('Verified three SHA256 hashes and nine native node definitions.', flush=True)
        if not args.run:
            return
        output = ROOT / 'runtime/k01' / run_id
        with compute_lease.Reservation(ROOT, 'inference', run_id):
            queue = read(client, '/queue')
            if queue['queue_running'] or queue['queue_pending']:
                raise RuntimeError('The baseline engine must be idle')
            revision = subprocess.check_output(
                ['git', '-c', f'safe.directory={COMFY.as_posix()}', 'rev-parse', 'HEAD'],
                cwd=COMFY,
                text=True,
                timeout=10,
            ).strip()
            output.mkdir(parents=True)
            write_json(
                output / 'environment.json',
                dict(
                    stats=stats, comfy_revision=revision, weights=weights, plan=plan, nodes=schema
                ),
            )
            print(f'Baseline record: {output}', flush=True)
            for width, height in plan['generation']['sizes']:
                case = output / f'{width}x{height}'
                case.mkdir()
                workflow = build_workflow(plan, width, height, f'k01/{run_id}/{case.name}')
                generate(client, case, workflow, width, height)


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError, httpx.HTTPError, ValueError, KeyError) as exc:
        print(f'Krea 2 baseline: {exc}', file=sys.stderr)
        raise SystemExit(1) from None
