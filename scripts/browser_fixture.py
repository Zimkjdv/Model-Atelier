"""Local browser fixture: fresh temporary DATA and an in-process fake engine.

No option accepts a production DATA path or engine URL. Never run as a service.
"""

import argparse
import asyncio
from contextlib import closing
from email import policy
from email.parser import BytesParser
import hashlib
import io
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
from uuid import uuid4
from typing import Literal

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import httpx
from PIL import Image
import uvicorn
from fastapi import FastAPI, Query
from backend import assets, catalog, gallery, jobs, workflows
from backend.main import create_app
from scripts.structure_fixture import STRUCTURE_NODES
from scripts import fooocus_fixture

ENGINE = 'http://mock-engine.invalid:8188'


INPAINT_NODES = {
    'LoadImage': dict(input=dict(required=dict(image=[[]])), output=['IMAGE', 'MASK']),
    'VAEEncode': dict(input=dict(required=dict(pixels=['IMAGE'], vae=['VAE'])), output=['LATENT']),
    'LoadImageMask': dict(
        input=dict(required=dict(image=[[]], channel=[['alpha', 'red', 'green', 'blue']])),
        output=['MASK'],
    ),
    'VAEEncodeForInpaint': dict(
        input=dict(
            required=dict(
                pixels=['IMAGE'],
                vae=['VAE'],
                mask=['MASK'],
                grow_mask_by=['INT', dict(min=0, max=64)],
            )
        ),
        output=['LATENT'],
    ),
    'ImageCompositeMasked': dict(
        input=dict(
            required=dict(
                destination=['IMAGE'],
                source=['IMAGE'],
                x=['INT', dict(min=0, max=8192)],
                y=['INT', dict(min=0, max=8192)],
                resize_source=['BOOLEAN'],
            ),
            optional=dict(mask=['MASK']),
        ),
        output=['IMAGE'],
    ),
}

REFERENCE_NODES = {
    'IPAdapterModelLoader': dict(
        input=dict(required=dict(ipadapter_file=[['plus.safetensors']])), output=['IPADAPTER']
    ),
    'CLIPVisionLoader': dict(
        input=dict(required=dict(clip_name=[['vision.safetensors']])), output=['CLIP_VISION']
    ),
    'IPAdapterAdvanced': dict(
        input=dict(
            required=dict(
                model=['MODEL'],
                ipadapter=['IPADAPTER'],
                image=['IMAGE'],
                weight=['FLOAT', dict(min=-1, max=5)],
                weight_type=[['linear', 'style transfer']],
                combine_embeds=[['concat']],
                start_at=['FLOAT', dict(min=0, max=1)],
                end_at=['FLOAT', dict(min=0, max=1)],
                embeds_scaling=[['V only']],
            ),
            optional=dict(
                image_negative=['IMAGE'], attn_mask=['MASK'], clip_vision=['CLIP_VISION']
            ),
        ),
        output=['MODEL'],
    ),
}


def uploaded_image(request):
    envelope = (
        b'Content-Type: '
        + request.headers['content-type'].encode('ascii')
        + b'\r\nMIME-Version: 1.0\r\n\r\n'
        + request.content
    )
    message = BytesParser(policy=policy.default).parsebytes(envelope)
    fields, image = {}, None
    for part in message.iter_parts():
        name = part.get_param('name', header='content-disposition')
        raw = part.get_payload(decode=True)
        if name == 'image':
            image = dict(name=part.get_filename(), sha256=hashlib.sha256(raw).hexdigest())
        else:
            fields[name] = raw.decode('utf-8')
    assert image and fields['overwrite'] == 'false' and fields['type'] == 'input'
    return image | fields


def fixture(data, count=None, legacy_ui=False, empty=False):
    if empty and count is not None:
        raise ValueError('Empty and populated initial states are mutually exclusive')
    state = {'prompts': 0, 'uploads': 0, 'engine_requests': 0, 'mode': 'uncertain'}
    generated = {}
    result_images = {}
    result_keys = []
    audit = []

    def engine(request):
        assert request.url.host == 'mock-engine.invalid', 'fixture cannot contact another engine'
        state['engine_requests'] += 1
        record = dict(
            sequence=state['engine_requests'], method=request.method, path=request.url.path
        )
        audit.append(record)
        del audit[:-1000]
        if state['mode'] == 'offline':
            raise httpx.ConnectError('fixture offline')
        name = request.url.path.rsplit('/', 1)[-1]
        if request.url.path == '/prompt':
            state['prompts'] += 1
            payload = json.loads(request.content)
            record['job_id'] = payload['prompt_id']
            if state['mode'] == 'uncertain':
                raise httpx.ReadTimeout('fixture: lost upstream response')
            identifier = payload['prompt_id']
            generated[identifier] = {
                'status': {'completed': True, 'status_str': 'success'},
                'outputs': {
                    next(
                        key
                        for key, node in payload['prompt'].items()
                        if node['class_type'] == 'SaveImage'
                    ): {
                        'images': [
                            {'filename': identifier + '.png', 'subfolder': '', 'type': 'output'}
                        ]
                    }
                },
            }
            if state['mode'] == 'failed':
                node_id = next(
                    key
                    for key, node in payload['prompt'].items()
                    if node['class_type'] == 'KSampler'
                )
                generated[identifier] = {
                    'status': {
                        'completed': False,
                        'status_str': 'error',
                        'messages': [
                            [
                                'execution_error',
                                {
                                    'prompt_id': identifier,
                                    'node_id': node_id,
                                    'node_type': 'KSampler',
                                    'exception_type': 'RuntimeError',
                                    'exception_message': 'Synthetic journey execution failure',
                                },
                            ]
                        ],
                    },
                    'outputs': {},
                }
            return httpx.Response(200, json={'prompt_id': identifier})
        if request.url.path == '/upload/image':
            state['uploads'] += 1
            uploaded = uploaded_image(request)
            record.update(uploaded)
            return httpx.Response(
                200, json={key: uploaded[key] for key in ('name', 'subfolder', 'type')}
            )
        if request.url.path.startswith('/history/'):
            return httpx.Response(200, json={name: generated[name]} if name in generated else {})
        if request.url.path == '/view':
            filename = request.url.params.get('filename', '')
            return httpx.Response(
                200,
                content=result_images.get(filename, raw.getvalue()),
                headers={'content-type': 'image/png'},
            )
        if state.get('krea2') and request.url.path.startswith('/object_info/'):
            from scripts.krea2_fixture import definitions

            nodes = definitions()
            if name in nodes:
                return httpx.Response(200, json={name: nodes[name]})
        if state.get('simple_style') and request.url.path.startswith('/object_info/'):
            if name == 'LoraLoader':
                return httpx.Response(
                    200,
                    json={
                        name: dict(
                            input=dict(
                                required=dict(
                                    model=['MODEL'],
                                    clip=['CLIP'],
                                    lora_name=[state['style_loras']],
                                    strength_model=['FLOAT', dict(min=-20, max=20)],
                                    strength_clip=['FLOAT', dict(min=-20, max=20)],
                                )
                            ),
                            output=['MODEL', 'CLIP'],
                        )
                    },
                )
            if name in ('IPAdapterModelLoader', 'CLIPVisionLoader'):
                definition = json.loads(json.dumps(REFERENCE_NODES[name]))
                file = (
                    'ip-adapter-plus-sdxl-vit-h.json'
                    if name == 'IPAdapterModelLoader'
                    else 'clip-vision-vit-h.json'
                )
                weight = json.loads((ROOT / 'models' / file).read_text(encoding='utf-8'))
                field = 'ipadapter_file' if name == 'IPAdapterModelLoader' else 'clip_name'
                definition['input']['required'][field][0] = [weight['filename']]
                return httpx.Response(200, json={name: definition})
        if state.get('flux_extensions') and request.url.path.startswith('/object_info/'):
            from scripts.flux_fixture import definitions

            if name in definitions():
                definition = definitions()[name]
                if name == 'KSampler' and state.get('simple_creation'):
                    definition['input']['required']['sampler_name'][0].extend(
                        ['euler_ancestral', 'dpmpp_2m']
                    )
                    definition['input']['required']['scheduler'][0].append('karras')
                return httpx.Response(200, json={name: definition})
        if name == 'CheckpointLoaderSimple':
            value = {name: {'input': {'required': {'ckpt_name': [['demo.safetensors']]}}}}
            if state.get('fooocus'):
                value[name]['input']['required']['ckpt_name'][0].append(
                    fooocus_fixture.flow.BASE['filename']
                )
        elif name == 'KSampler':
            value = {
                name: {
                    'input': {
                        'required': {
                            'sampler_name': [
                                ['euler', 'euler_ancestral', 'dpmpp_2m']
                                if state.get('simple_creation')
                                else ['euler']
                            ],
                            'scheduler': [
                                ['normal', 'karras'] if state.get('simple_creation') else ['normal']
                            ],
                            'steps': ['INT', {'min': 1, 'max': 10000, 'default': 20}],
                            'cfg': ['FLOAT', {'min': 0, 'max': 100, 'default': 7}],
                            'denoise': ['FLOAT', {'min': 0, 'max': 1, 'default': 1}],
                        }
                    }
                }
            }
        elif request.url.path.startswith('/object_info/') and name in fooocus_fixture.NODES:
            value = {name: fooocus_fixture.NODES[name]}
        elif request.url.path.startswith('/object_info/') and name in STRUCTURE_NODES:
            value = {name: STRUCTURE_NODES[name]}
        elif request.url.path.startswith('/object_info/') and name in INPAINT_NODES:
            value = {name: INPAINT_NODES[name]}
        elif request.url.path.startswith('/object_info/') and name in REFERENCE_NODES:
            value = {name: REFERENCE_NODES[name]}
        elif request.url.path.startswith('/object_info/'):
            value = {name: {'input': {'required': {}}}}
        elif name == 'system_stats':
            value = {'system': {}, 'devices': []}
        elif name == 'execution-device':
            return httpx.Response(404, json={})
        elif name == 'queue':
            value = {'queue_running': [], 'queue_pending': []}
        else:
            value = {}
        return httpx.Response(200, json=value)

    app = create_app(
        data_root=data,
        root=ROOT / 'runtime' / 'q04-baseline-ui' if legacy_ui else ROOT,
        engine_client_factory=lambda **kw: httpx.AsyncClient(
            transport=httpx.MockTransport(engine), **kw
        ),
    )
    context = app.state.context
    context.initialize()
    context.gpu_info = lambda: ([], None)

    with closing(sqlite3.connect(context.DB)) as db, db:
        db.execute('INSERT OR REPLACE INTO settings VALUES (?, ?)', ('comfy_url', ENGINE))
    catalog.merge(context.DB, ENGINE, ['demo.safetensors'])
    catalog.select(context.DB, ENGINE, 'demo.safetensors')
    catalog.update_metadata(context.DB, ENGINE, 'demo.safetensors', {'architecture': 'sdxl'})
    raw = io.BytesIO()
    Image.new('RGB', (64, 64), '#718d76').save(raw, 'PNG')
    asset = mask_asset = artwork = None
    if not empty:
        asset = assets.create(context.DB, data / 'assets', raw.getvalue(), 'qa-source.png')
        mask_image = Image.new('RGB', (64, 64), 'black')
        mask_image.paste('white', (32, 0, 64, 64))
        mask_bytes = io.BytesIO()
        mask_image.save(mask_bytes, 'PNG')
        mask_asset = assets.create(
            context.DB, data / 'assets', mask_bytes.getvalue(), 'qa-mask.png'
        )
        graph = workflows.build(
            dict(
                checkpoint='demo.safetensors',
                prompt='fixture forest',
                negative_prompt='blurry',
                width=64,
                height=64,
                seed=str(2**64 - 1),
                steps=20,
                cfg=7,
                sampler_name='euler',
                scheduler='normal',
                denoise=1,
            )
        )
        job_id = str(uuid4())
        jobs.reserve(context.DB, job_id, ENGINE, graph, 'demo.safetensors', 'fixture-v1')
        job = jobs.update(
            context.DB,
            job_id,
            status='completed',
            prompt_id=str(uuid4()),
            history={
                'status': {'completed': True, 'status_str': 'success'},
                'outputs': {
                    '7': {
                        'images': [
                            {'filename': 'qa-artwork.png', 'subfolder': '', 'type': 'output'}
                        ]
                    }
                },
            },
        )
        artwork, _ = gallery.save(
            context.DB, data / 'artworks', job, gallery.outputs(job)[0], raw.getvalue()
        )
    if count is not None:
        from scripts.listing_dataset import seed

        with closing(sqlite3.connect(context.DB)) as db, db:
            db.execute(
                "DELETE FROM settings WHERE key GLOB 'artwork:*' OR key GLOB 'job:*' OR key GLOB 'asset:*'"
            )
        seed(context, count)

    @app.middleware('http')
    async def delayed_save(request, call_next):
        if request.url.path in ('/api/drafts', '/api/flux/drafts') and request.method == 'POST':
            await asyncio.sleep(0.5)
        return await call_next(request)

    wrapper = FastAPI(lifespan=app.router.lifespan_context)

    @wrapper.post('/qa/training-review')
    def training_review_fixture(count: int = Query(default=3, ge=3, le=125)):
        from scripts.training_dataset import initialize

        source = data / ('review-source-' + str(uuid4()))
        source.mkdir()
        for name, color in [('a.png', 'red'), ('b.png', 'green'), ('c.png', 'blue')]:
            Image.new('RGB', (48, 64), color).save(source / name)
        for index in range(count - 3):
            Image.new('RGB', (48, 64), (index + 1, index * 17 % 256, index * 37 % 256)).save(
                source / f'z{index:04d}.png'
            )
        dataset = initialize(
            source,
            dataset_id='qa-human-review',
            version='v1',
            kind='style',
            subject_id='qa-style',
            trigger='ma_qa_style',
        )
        dataset.images[1].split = 'validation'
        dataset.images[2].split = 'excluded'
        dataset.images[2].exclusion_reason = 'Synthetic excluded case'
        if count > 3:
            dataset.images[-1].split = 'test'
        return dict(source_root=str(source), manifest_json=dataset.model_dump_json())

    fooocus_fixture.install(wrapper, context, state, ENGINE)

    @wrapper.get('/qa/state')
    def status():
        return dict(
            state,
            empty_start=empty,
            artwork_id=artwork['id'] if artwork else None,
            asset_id=asset['id'] if asset else None,
            mask_asset_id=mask_asset['id'] if mask_asset else None,
        )

    @wrapper.post('/qa/simple-creation')
    def prepare_simple_creation(enabled: bool = True):
        state['simple_creation'] = enabled
        return {'synthetic_only': True}

    @wrapper.post('/qa/krea2')
    def prepare_krea2(enabled: bool = True):
        state['krea2'] = enabled
        return {'synthetic_only': True}

    style_catalogs = None

    @wrapper.post('/qa/simple-style')
    def prepare_simple_style(enabled: bool = True, pair: bool = False):
        nonlocal style_catalogs
        from backend import loras, adapter_catalog

        keys = ('loras:' + ENGINE, 'adapters:' + ENGINE)
        if not enabled:
            with closing(sqlite3.connect(context.DB)) as db, db:
                for key, row in (style_catalogs or {}).items():
                    if row:
                        db.execute('INSERT OR REPLACE INTO settings VALUES (?, ?)', (key, row[0]))
                    else:
                        db.execute('DELETE FROM settings WHERE key=?', (key,))
            style_catalogs = None
            state['simple_style'] = False
            return {'synthetic_only': True}
        if style_catalogs is None:
            with closing(sqlite3.connect(context.DB)) as db:
                style_catalogs = {
                    key: db.execute('SELECT value FROM settings WHERE key=?', (key,)).fetchone()
                    for key in keys
                }
        weight = json.loads(
            (ROOT / 'models/pixel-art-lora-sdxl-comfy-v1.json').read_text(encoding='utf-8')
        )
        names = [weight['filename']]
        if pair:
            names.append('fixture-second.safetensors')
        state['style_loras'] = names
        loras.merge(context.DB, ENGINE, names)
        if pair:
            loras.update_metadata(
                context.DB, ENGINE, names[1], dict(architecture='sdxl', version='test')
            )
        loras.update_metadata(
            context.DB,
            ENGINE,
            weight['filename'],
            dict(architecture='sdxl', sha256=weight['sha256'], version=weight['version']),
        )
        parts = [
            json.loads((ROOT / 'models' / file).read_text(encoding='utf-8'))
            for file in ('ip-adapter-plus-sdxl-vit-h.json', 'clip-vision-vit-h.json')
        ]
        adapter_catalog.merge(
            context.DB,
            ENGINE,
            dict(ipadapter=[parts[0]['filename']], clip_vision=[parts[1]['filename']]),
        )
        for part, role in zip(parts, ('ipadapter', 'clip_vision')):
            spec = adapter_catalog.ROLES[role]
            adapter_catalog.update_metadata(
                context.DB,
                ENGINE,
                role,
                part['filename'],
                dict(
                    family=spec[2],
                    architecture=spec[3],
                    sha256=part['sha256'],
                    version=part['version'],
                ),
            )
        state['simple_style'] = True
        return {'synthetic_only': True}

    @wrapper.post('/qa/flux-extensions')
    def prepare_flux_extensions(enabled: bool = True):
        from scripts.flux_fixture import register

        if not enabled:
            state.update(flux_extensions=False, mode='uncertain')
            return {'synthetic_only': True}
        register(context, ENGINE)
        state.update(flux_extensions=True, mode='success')
        return {'synthetic_only': True, 'asset_id': asset['id']}

    @wrapper.get('/qa/engine-audit')
    def engine_audit(after: int = 0):
        return [entry for entry in audit if entry['sequence'] > after]

    @wrapper.post('/qa/conflict')
    def conflict():
        value = gallery.get(context.DB, artwork['id'])
        gallery.organize(context.DB, artwork['id'], value['revision'], {'notes': 'another window'})
        return {'ok': True}

    @wrapper.post('/qa/studio-results')
    def studio_results(multi: bool = False, registered: bool = False):
        # Only the engine holds the pixels until the browser explicitly imports an output.
        records = []
        for index in range(9):
            identifier = str(uuid4())
            seed = str(2**64 - 1 - index)
            model = 'demo.safetensors' if registered else f'canvas-{index}.safetensors'
            workflow = workflows.build(
                dict(
                    checkpoint=model,
                    prompt='canvas fixture',
                    negative_prompt='',
                    width=640,
                    height=360,
                    seed=seed,
                    steps=20,
                    cfg=7,
                    sampler_name='euler',
                    scheduler='normal',
                    denoise=1,
                )
            )
            jobs.reserve(context.DB, identifier, ENGINE, workflow, model)
            result_keys.append(('job:' + identifier,))
            images = []
            for output in range(2 if multi and index == 8 else 1):
                name = f'{identifier}-{output}.png'
                size = (360, 640) if output else (640 + index * 8, 360)
                image = Image.new('RGB', size, (54 + index * 18, 85 + output * 85, 128))
                image.paste((250, 230, 190), (10, 10, 30 + index * 24, 70))
                stream = io.BytesIO()
                image.save(stream, 'PNG')
                result_images[name] = stream.getvalue()
                images.append(dict(filename=name, subfolder='', type='output'))
            value = jobs.update(
                context.DB,
                identifier,
                status='completed',
                history={
                    'status': {'completed': True, 'status_str': 'success'},
                    'outputs': {'7': {'images': images}},
                },
            )
            for source in gallery.outputs(value):
                result_keys.append(('artwork:' + gallery.output_id(value, source),))
            records.append(dict(id=identifier, seed=seed, model=model))
        return records[::-1]

    @wrapper.post('/qa/studio-results/reset')
    def reset_studio_results():
        with closing(sqlite3.connect(context.DB)) as db, db:
            db.executemany('DELETE FROM settings WHERE key=?', result_keys)
        result_keys.clear()
        result_images.clear()
        return {'ok': True}

    @wrapper.post('/qa/artwork-set')
    def artwork_set():
        group = 'v03-' + uuid4().hex[:8]
        records = []
        for index, size in enumerate(((128, 64), (64, 128), (96, 96), (128, 96), (64, 64))):
            choices = [
                dict(
                    name='fixture-alpha.safetensors',
                    enabled=True,
                    strength_model=0.5,
                    strength_clip=1,
                ),
                dict(
                    name='fixture-beta.safetensors',
                    enabled=True,
                    strength_model=0.8,
                    strength_clip=0.25,
                ),
            ]
            if index % 2:
                choices.reverse()
            checkpoint = 'fixture-model-' + ('a' if index % 2 == 0 else 'b') + '.safetensors'
            settings = dict(
                title=group + '-' + str(index + 1),
                prompt=group + ' scene ' + str(index + 1),
                negative_prompt='fixture negative ' + str(index),
                checkpoint=checkpoint,
                width=size[0],
                height=size[1],
                seed=str(2**64 - 1 - index),
                steps=12 + 4 * index,
                cfg=5 + index,
                sampler_name='euler',
                scheduler='normal',
                denoise=0.5 + index / 10,
                loras=choices,
            )
            identifier = str(uuid4())
            metadata = [
                dict(
                    name=choice['name'],
                    version='fixture-v1',
                    strength_model=choice['strength_model'],
                    strength_clip=choice['strength_clip'],
                )
                for choice in choices
            ]
            jobs.reserve(
                context.DB,
                identifier,
                ENGINE,
                workflows.build(settings),
                checkpoint,
                'fixture-v03',
                lora_metadata=metadata,
                workflow_id='checkpoint-text2image-v1',
            )
            job = jobs.update(
                context.DB,
                identifier,
                status='completed',
                history={
                    'status': {'completed': True, 'status_str': 'success'},
                    'outputs': {
                        '7': {
                            'images': [
                                {
                                    'filename': settings['title'] + '.png',
                                    'subfolder': '',
                                    'type': 'output',
                                }
                            ]
                        }
                    },
                },
            )
            image = Image.new(
                'RGB', size, ('#718d76', '#a18d71', '#718da1', '#9871a1', '#a17171')[index]
            )
            image.paste('white', (0, 0, size[0] // 4, size[1] // 4))
            encoded = io.BytesIO()
            image.save(encoded, 'PNG')
            record, _ = gallery.save(
                context.DB, data / 'artworks', job, gallery.outputs(job)[0], encoded.getvalue()
            )
            records.append(record)
        return dict(group=group, items=records)

    @wrapper.post('/qa/resource-samples')
    def resource_samples():
        from backend import resource_sampling
        from datetime import datetime, timedelta, timezone

        identifier = str(uuid4())
        jobs.reserve(context.DB, identifier, ENGINE, graph, 'demo.safetensors', 'fixture-v1')
        jobs.update(context.DB, identifier, status='submitting')
        owner = 'fixture-resource-samples'
        resource_sampling.claim(context.DB, owner, resource_sampling.now())
        for seconds in (0, 2, 4):
            stamp = (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat()
            resource_sampling.record(
                context.DB,
                owner,
                [identifier],
                dict(
                    system=dict(ram_total=16 * 1024**3, ram_free=8 * 1024**3),
                    devices=[
                        dict(
                            name='測試 GPU',
                            type='cuda',
                            index=0,
                            vram_total=12 * 1024**3,
                            vram_free=5 * 1024**3,
                        )
                    ],
                ),
                stamp,
            )
        history = json.loads(json.dumps(job['history']))
        history['outputs']['7']['images'][0]['filename'] = 'e05-' + identifier + '.png'
        done = jobs.update(context.DB, identifier, status='completed', history=history)
        record, _ = gallery.save(
            context.DB, data / 'artworks', done, gallery.outputs(done)[0], raw.getvalue()
        )
        return record

    extended_registration = None

    @wrapper.post('/qa/extended-models')
    def extended_models():
        nonlocal extended_registration
        if extended_registration is None:
            with closing(sqlite3.connect(context.DB)) as db:
                extended_registration = db.execute(
                    'SELECT value FROM settings WHERE key=?', ('catalog:' + ENGINE,)
                ).fetchone()[0]
        catalog.merge(context.DB, ENGINE, ['demo.safetensors', 'alternate.safetensors'])
        for index, name in enumerate(('demo.safetensors', 'alternate.safetensors')):
            catalog.update_metadata(
                context.DB,
                ENGINE,
                name,
                dict(
                    architecture='sdxl',
                    version='fixture-r06-' + str(index + 1),
                    sha256=str(index + 1) * 64,
                ),
            )
        return {'ok': True}

    @wrapper.post('/qa/extended-models/reset')
    def reset_extended_models():
        nonlocal extended_registration
        if extended_registration is not None:
            with closing(sqlite3.connect(context.DB)) as db, db:
                db.execute(
                    'UPDATE settings SET value=? WHERE key=?',
                    (extended_registration, 'catalog:' + ENGINE),
                )
            extended_registration = None
        return {'ok': True}

    comparison_context = None
    comparison_registration = None

    @wrapper.post('/qa/comparison-context')
    def comparison_data():
        nonlocal comparison_context, comparison_registration
        if comparison_context is None:
            from scripts.comparison_fixture import prepare

            with closing(sqlite3.connect(context.DB)) as db:
                comparison_registration = {
                    key: db.execute('SELECT value FROM settings WHERE key=?', (key,)).fetchone()
                    for key in ('catalog:' + ENGINE, 'loras:' + ENGINE)
                }
            comparison_context = prepare(context, ROOT, ENGINE)
        return comparison_context

    @wrapper.post('/qa/comparison-context/reset')
    def reset_comparison_data():
        nonlocal comparison_context, comparison_registration
        with closing(sqlite3.connect(context.DB)) as db, db:
            for key, row in (comparison_registration or {}).items():
                if row:
                    db.execute('INSERT OR REPLACE INTO settings VALUES (?, ?)', (key, row[0]))
                else:
                    db.execute('DELETE FROM settings WHERE key=?', (key,))
            for entry in (comparison_context or {}).get('outputs', []):
                for key in ('job:' + entry['job']['id'], 'artwork:' + entry['artwork']['id']):
                    db.execute('DELETE FROM settings WHERE key=?', (key,))
        comparison_context = comparison_registration = None
        return {'ok': True}

    @wrapper.post('/qa/engine/{mode}')
    def engine_mode(mode: Literal['offline', 'success', 'uncertain', 'failed']):
        state['mode'] = mode
        return {'ok': True}

    @wrapper.post('/qa/model-selection/reset')
    def reset_selection():
        catalog.mutate(context.DB, ENGINE, lambda value: value.update(selected=None))
        return {'ok': True}

    @wrapper.post('/qa/populate')
    def populate():
        from scripts.listing_dataset import seed

        seed(context, 125)
        return {'ok': True}

    task_drawer_keys = []

    @wrapper.post('/qa/task-drawer-jobs')
    def task_drawer_jobs():
        active_ids = [str(uuid4()) for _ in range(25)]
        other_engine = 'http://previous-engine.invalid:8189'
        rows = []
        for index, identifier in enumerate([*active_ids, *(str(uuid4()) for _ in range(41))]):
            status = 'running' if index < 25 else 'completed'
            job = dict(
                id=identifier,
                prompt_id=identifier,
                status='unknown' if index == 0 else status,
                engine_url=other_engine if index % 2 == 0 else ENGINE,
                checkpoint='demo.safetensors',
                workflow={},
                created_at=f'2025-01-01T00:{index // 60:02d}:{index % 60:02d}+00:00',
                revision=1,
            )
            rows.append(('job:' + identifier, json.dumps(job)))
        with closing(sqlite3.connect(context.DB)) as db, db:
            db.executemany('INSERT INTO settings VALUES (?, ?)', rows)
        task_drawer_keys.extend((key,) for key, _ in rows)
        return dict(active_ids=active_ids, other_engine=other_engine)

    @wrapper.post('/qa/task-drawer-jobs/finish-five')
    def finish_task_drawer_jobs():
        with closing(sqlite3.connect(context.DB)) as db, db:
            db.executemany(
                "UPDATE settings SET value=json_set(value,'$.status','completed') WHERE key=?",
                task_drawer_keys[20:25],
            )
        return {'ok': True}

    @wrapper.post('/qa/task-drawer-jobs/reset')
    def reset_task_drawer_jobs():
        with closing(sqlite3.connect(context.DB)) as db, db:
            db.executemany('DELETE FROM settings WHERE key=?', task_drawer_keys)
        task_drawer_keys.clear()
        return {'ok': True}

    wrapper.mount('/', app)
    return wrapper


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, required=True)
    initial = parser.add_mutually_exclusive_group()
    initial.add_argument('--count', type=int, choices=[100, 1000, 10000])
    initial.add_argument(
        '--empty', action='store_true', help='Start a journey with no seeded images or jobs'
    )
    parser.add_argument(
        '--legacy-ui',
        action='store_true',
        help='Use the fixed Q06 UI archived under runtime/q04-baseline-ui',
    )
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='atelier-browser-') as folder:
        uvicorn.run(
            fixture(Path(folder), args.count, args.legacy_ui, args.empty),
            host='127.0.0.1',
            port=args.port,
            log_level='warning',
        )
