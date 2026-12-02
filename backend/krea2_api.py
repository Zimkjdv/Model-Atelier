"""Krea 2 Turbo submission, drafts and complete settings restoration."""

from pathlib import PurePosixPath
from typing import Literal
from uuid import UUID

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend import (
    cancellation,
    compute_lease,
    diagnostics,
    drafts,
    failures,
    gallery,
    jobs,
    krea2_workflows,
    node_preflight,
    runtime_metadata,
    template_context,
)
from backend.schemas import Settings

WORKFLOW_ID = krea2_workflows.WORKFLOW_ID
DRAFT_PREFIX = 'krea2_draft:'
OUTPUTS = {
    'UNETLoader': ['MODEL'],
    'CLIPLoader': ['CLIP'],
    'VAELoader': ['VAE'],
    'CLIPTextEncode': ['CONDITIONING'],
    'ConditioningZeroOut': ['CONDITIONING'],
    'EmptyLatentImage': ['LATENT'],
    'KSampler': ['LATENT'],
    'VAEDecode': ['IMAGE'],
    'SaveImage': [],
}
LINK_TYPES = {
    'clip': 'CLIP',
    'conditioning': 'CONDITIONING',
    'model': 'MODEL',
    'positive': 'CONDITIONING',
    'negative': 'CONDITIONING',
    'latent_image': 'LATENT',
    'samples': 'LATENT',
    'vae': 'VAE',
    'images': 'IMAGE',
}


class Input(BaseModel):
    model_config = ConfigDict(extra='forbid')
    workflow_id: Literal['krea2-turbo-text2image-v1'] = WORKFLOW_ID
    engine_url: str = Field(min_length=1, max_length=2048)
    title: str = Field(default='Krea 2 草稿', min_length=1, max_length=100)
    prompt: str = Field(default='', max_length=20000)
    seed: str = Field(default='0', strict=True, pattern=r'^[0-9]{1,20}$')
    width: int = Field(default=1024, strict=True)
    height: int = Field(default=1024, strict=True)
    template_selection: template_context.Selection | None = None

    @field_validator('engine_url')
    @classmethod
    def valid_engine(cls, value):
        return Settings.validate_url(value)

    @field_validator('seed')
    @classmethod
    def valid_seed(cls, value):
        seed = int(value)
        if seed > 2**64 - 1:
            raise ValueError('seed 超過 64 位非負整數範圍')
        return str(seed)

    @model_validator(mode='after')
    def verified_size(self):
        if (self.width, self.height) not in krea2_workflows.SIZES:
            raise ValueError('請選擇 Krea 2 已驗收的尺寸')
        if (
            self.template_selection is not None
            and self.template_selection.entry()[1].family != 'krea2'
        ):
            raise ValueError('起始配方與 Krea 2 工作流程不符')
        return self

    def graph(self):
        return krea2_workflows.build_workflow(self.prompt, self.seed, self.width, self.height)


class Generate(Input):
    request_id: UUID
    prompt: str = Field(min_length=1, max_length=20000)

    @field_validator('prompt')
    @classmethod
    def validate_prompt(cls, value):
        if not value.strip():
            raise ValueError('請填寫提示詞')
        return value


class Draft(Input):
    revision: int | None = Field(default=None, strict=True, ge=1)


def components():
    plan = krea2_workflows.PLAN
    snapshot = []
    for role, source in zip(
        ('diffusion_model', 'text_encoder', 'vae'), plan['components'], strict=True
    ):
        path = PurePosixPath(source['path'])
        snapshot.append(
            dict(
                role=role,
                category=path.parent.name,
                name=path.name,
                version=plan['revision'],
                architecture='krea2',
                source_url=f'https://huggingface.co/{plan["repository"]}/blob/{plan["revision"]}/{path}',
                expected_sha256=source['sha256'],
                size_bytes=source['size_bytes'],
                hash_verified=False,
            )
        )
    return snapshot


def restore(item, host):
    try:
        if item.get('workflow_id') != WORKFLOW_ID:
            raise ValueError()
        graph = item['workflow']
        seed = graph['7']['inputs']['seed']
        if type(seed) is not int:
            raise ValueError()
        latent = graph['6']['inputs']
        value = Input(
            engine_url=item['engine_url'],
            prompt=graph['4']['inputs']['text'],
            seed=str(seed),
            width=latent['width'],
            height=latent['height'],
        )
        if value.graph() != graph:
            raise ValueError()
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(422, '此工作流程無法完整還原至 Krea 2 表單。') from exc
    return dict(
        settings=value.model_dump(exclude_none=True),
        sampling=krea2_workflows.SAMPLING,
        engine_matches=item['engine_url'] == host.engine_url(),
        component_metadata=item.get('component_metadata'),
        runtime_metadata=item.get('runtime_metadata'),
        template_context=item.get('template_context'),
    )


async def submit(host, value):
    job_id = str(value.request_id)
    diagnostics.bind_submission(value.request_id, WORKFLOW_ID)
    graph = value.graph()
    try:
        existing = jobs.get(host.DB, job_id)
    except KeyError:
        pass
    else:
        if (existing.get('workflow_id'), existing['engine_url'], existing['workflow']) != (
            WORKFLOW_ID,
            value.engine_url,
            graph,
        ) or not template_context.matches(
            existing.get('template_context'), value.template_selection
        ):
            raise HTTPException(409, '此請求 ID 已用於其他工作流程')
        diagnostics.record_job('submission_recovered', existing)
        return existing
    if value.engine_url != host.engine_url():
        raise HTTPException(409, '引擎設定已變更，請重新載入設定。')
    try:
        compute_lease.check_training(host.ROOT, value.engine_url)
    except compute_lease.ComputeBusy as exc:
        raise HTTPException(409, str(exc)) from exc
    metadata = components()
    model = metadata[0]
    try:
        job, fresh = jobs.reserve(
            host.DB,
            job_id,
            value.engine_url,
            graph,
            model['name'],
            model['version'],
            model,
            [],
            workflow_id=WORKFLOW_ID,
            component_metadata=metadata,
            generation_settings=value.model_dump(exclude={'request_id', 'template_selection'}),
            template_selection=value.template_selection,
        )
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    if not fresh:
        return job

    def fail(status, message, code='preflight_invalid', **changes):
        failure = failures.info(code)
        if code == 'preflight_invalid':
            failure['message'] = message[:400]
        cancellation.persist(
            host, job, status='failed', error=message, failure_info=failure, **changes
        )
        raise HTTPException(status, dict(message=message, job_id=job_id, failure_info=failure))

    async with host.http_client(timeout=15, trust_env=False) as client:
        try:
            await node_preflight.validate_graph(
                client,
                value.engine_url,
                graph,
                label='Krea 2',
                outputs=OUTPUTS,
                link_types=LINK_TYPES,
            )
        except httpx.HTTPError:
            fail(503, '無法讀取原 ComfyUI 的 Krea 2 節點。', 'engine_offline')
        except ValueError as exc:
            fail(422, str(exc))
        observation = await runtime_metadata.capture(client, job)
        job, captured = jobs.freeze_runtime(host.DB, job, observation)
        if not captured:
            raise HTTPException(409, '任務狀態已更新，請查詢原任務。')
        if value.engine_url != host.engine_url():
            fail(409, '驗證期間引擎設定已變更。', 'engine_changed')
        if observation['execution_device']['status'] == 'unavailable':
            fail(409, '原 ComfyUI 回報執行裝置不可用。', 'execution_device_unavailable')
        job = cancellation.persist(host, job, status='submitting')
        try:
            async with compute_lease.dispatch(host.ROOT, value.engine_url):
                response = await client.post(
                    value.engine_url + '/prompt',
                    json=dict(
                        prompt=graph,
                        prompt_id=job_id,
                        client_id=job_id,
                        extra_data=dict(model_atelier_job_id=job_id),
                    ),
                )
            if response.status_code == 400:
                try:
                    upstream_error = response.json()
                except ValueError:
                    upstream_error = dict(http_status=400, body=response.text)
                fail(
                    422,
                    'ComfyUI 拒絕 Krea 2 工作流程。',
                    'workflow_rejected',
                    upstream_error=upstream_error,
                )
            response.raise_for_status()
            receipt = response.json()
            prompt_id = str(UUID(receipt['prompt_id']))
        except compute_lease.ComputeBusy as exc:
            fail(409, str(exc), 'training_busy')
        except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
            return jobs.compare_update(
                host.DB, job, status='unknown', error='提交結果待確認，請查詢原任務。'
            )[0]
        return jobs.compare_update(
            host.DB, job, status='queued', prompt_id=prompt_id, submission=receipt
        )[0]


def install(app, host, job_lock):
    @app.get('/api/krea2/workflow')
    def description():
        return dict(
            id=WORKFLOW_ID,
            sizes=krea2_workflows.SIZES,
            components=components(),
            sampling=krea2_workflows.SAMPLING,
            batch_size=1,
        )

    @app.get('/api/krea2/readiness')
    async def readiness():
        engine_url = host.engine_url()
        sample = krea2_workflows.PLAN['generation']
        graph = krea2_workflows.build_workflow(
            sample['prompt'], sample['seed'], *krea2_workflows.SIZES[0]
        )
        message = None
        async with host.http_client(timeout=5, trust_env=False) as client:
            try:
                await node_preflight.validate_graph(
                    client,
                    engine_url,
                    graph,
                    label='Krea 2',
                    outputs=OUTPUTS,
                    link_types=LINK_TYPES,
                )
            except httpx.HTTPError:
                message = '無法讀取 ComfyUI 的 Krea 2 節點。請檢查引擎連線與版本。'
            except ValueError as exc:
                message = str(exc)
        if engine_url != host.engine_url():
            message = '引擎設定已變更，請重新檢查。'
        return dict(**description(), engine_url=engine_url, ready=message is None, message=message)

    @app.get('/api/krea2/drafts')
    def list_drafts():
        return drafts.list_all(host.DB, prefix=DRAFT_PREFIX)

    def save(value, draft_id=None):
        try:
            return drafts.save(
                host.DB,
                value.model_dump(exclude={'revision'}, exclude_none=True),
                draft_id,
                value.revision,
                prefix=DRAFT_PREFIX,
            )
        except KeyError as exc:
            raise HTTPException(404, '找不到 Krea 2 草稿') from exc
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc

    @app.post('/api/krea2/drafts')
    def create_draft(value: Draft):
        return save(value)

    @app.put('/api/krea2/drafts/{draft_id}')
    def update_draft(draft_id: UUID, value: Draft):
        return save(value, str(draft_id))

    @app.post('/api/krea2/generate')
    async def generate(value: Generate):
        async with job_lock(value.request_id):
            return await submit(host, value)

    @app.get('/api/krea2/jobs/{job_id}/creation-settings')
    def job_settings(job_id: UUID):
        try:
            item = jobs.get(host.DB, str(job_id))
        except KeyError as exc:
            raise HTTPException(404, '找不到任務') from exc
        if item['status'] not in cancellation.TERMINAL:
            raise HTTPException(409, '請先確認原任務的終止狀態。')
        return dict(job_id=str(job_id), **restore(item, host))

    @app.get('/api/krea2/artworks/{artwork_id}/creation-settings')
    def artwork_settings(artwork_id: UUID):
        try:
            item = gallery.get(host.DB, str(artwork_id))
        except KeyError as exc:
            raise HTTPException(404, '找不到作品') from exc
        return dict(artwork_id=str(artwork_id), **restore(item, host))
