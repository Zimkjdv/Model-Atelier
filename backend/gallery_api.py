"""Only import filenames recorded by a successful, platform-owned job."""

import asyncio
import json
import tempfile
import zipfile
from uuid import UUID
from typing import Literal

import httpx
from fastapi import HTTPException, Response
from fastapi.responses import FileResponse, StreamingResponse
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend import gallery, jobs, catalog, workflows, lora_records, image_workflows


class Ratings(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    prompt_adherence: int | None = Field(ge=1, le=5)
    character_consistency: int | None = Field(ge=1, le=5)
    visual_style: int | None = Field(ge=1, le=5)
    composition: int | None = Field(ge=1, le=5)


class OrganizationInput(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    revision: int = Field(ge=0, le=9007199254740991)
    favorite: bool = False
    notes: str = Field(default='', max_length=10000)
    archived: bool = False
    ratings: Ratings = Field(default_factory=lambda: Ratings(**gallery.RATING_DEFAULTS))

    @model_validator(mode='after')
    def at_least_one_change(self):
        if not self.model_fields_set - {'revision'}:
            raise ValueError('至少提供收藏、筆記、封存或評分欄位')
        return self


class ArtworkDownloadInput(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    artwork_ids: list[str] = Field(min_length=1, max_length=100)

    @model_validator(mode='after')
    def unique_identifiers(self):
        if len(set(self.artwork_ids)) != len(self.artwork_ids):
            raise ValueError('作品不能重複')
        if any(str(UUID(value)) != value for value in self.artwork_ids):
            raise ValueError('作品識別碼格式不正確')
        return self


MAX_DOWNLOAD_BYTES = 256 * 1024 * 1024


def install(app, host):
    from backend import job_results

    job_results.install(app, host)
    import_lock = asyncio.Lock()

    def lookup(artwork_id):
        try:
            return gallery.get(host.DB, str(artwork_id))
        except KeyError:
            raise HTTPException(404, '找不到作品')

    def summary(item):
        value = {k: v for k, v in item.items() if k != 'workflow'}
        value['lora_metadata'] = item.get('lora_metadata')
        folder = host.DATA / 'artworks'
        value['image_available'] = (folder / (item['id'] + '.' + item['extension'])).is_file()
        value['thumbnail_available'] = (folder / (item['id'] + '.thumb.png')).is_file()
        return value

    @app.get('/api/artworks')
    def list_artworks(
        scope: Literal['active', 'archived', 'all'] = 'active', favorites_only: bool = False
    ):
        return [
            summary(item)
            for item in gallery.list_all(host.DB)
            if (scope == 'all' or item['archived'] == (scope == 'archived'))
            and (not favorites_only or item['favorite'])
        ]

    @app.post('/api/artwork-downloads')
    def download_artworks(value: ArtworkDownloadInput):
        """Package only saved originals; never download again from an engine."""
        targets = []
        size = 0
        for artwork_id in value.artwork_ids:
            item = lookup(artwork_id)
            target = host.DATA / 'artworks' / (artwork_id + '.' + item['extension'])
            try:
                size += target.stat().st_size
            except OSError:
                raise HTTPException(
                    409, f'原圖無法讀取：{item["title"]}。未產生 ZIP，選取保持不變。'
                )
            if size > MAX_DOWNLOAD_BYTES:
                raise HTTPException(413, '所選原圖超過 256 MiB，請分批下載。')
            targets.append(target)
        archive = tempfile.SpooledTemporaryFile(max_size=8 * 1024 * 1024)
        try:
            with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_STORED) as bundle:
                for target in targets:
                    bundle.write(target, arcname=target.name)
            length = archive.tell()
            archive.seek(0)
        except OSError:
            archive.close()
            raise HTTPException(409, '原圖讀取或打包失敗；未產生 ZIP，請確認檔案後再下載。')
        except BaseException:
            archive.close()
            raise

        def chunks():
            try:
                while chunk := archive.read(64 * 1024):
                    yield chunk
            finally:
                archive.close()

        return StreamingResponse(
            chunks(),
            media_type='application/zip',
            headers={
                'Content-Disposition': 'attachment; filename="model-atelier-artworks.zip"',
                'Content-Length': str(length),
                'X-Content-Type-Options': 'nosniff',
                'Cache-Control': 'no-store',
            },
            background=BackgroundTask(archive.close),
        )

    @app.patch('/api/artworks/{artwork_id}/organization')
    def organize(artwork_id: UUID, value: OrganizationInput):
        try:
            item = gallery.organize(
                host.DB,
                str(artwork_id),
                value.revision,
                value.model_dump(exclude_unset=True, exclude={'revision'}),
            )
            return summary(item)
        except KeyError:
            raise HTTPException(404, '找不到作品')
        except gallery.RevisionConflict as exc:
            raise HTTPException(409, str(exc))

    @app.get('/api/artworks/{artwork_id}')
    def detail(artwork_id: UUID):
        return summary(lookup(artwork_id))

    @app.get('/api/artworks/{artwork_id}/workflow')
    def workflow(artwork_id: UUID):
        return Response(
            json.dumps(lookup(artwork_id)['workflow'], ensure_ascii=False, indent=2),
            media_type='application/json',
            headers={'Content-Disposition': f'attachment; filename="{artwork_id}.json"'},
        )

    @app.get('/api/artworks/{artwork_id}/creation-settings')
    def creation_settings(artwork_id: UUID):
        item = lookup(artwork_id)

        def validate(value):
            schema = (
                host.ReferenceInput
                if item.get('workflow_id') == 'checkpoint-ipadapter-reference-v1'
                else host.StructureInput
                if item.get('workflow_id') == 'checkpoint-structure-controlnet-v3'
                else host.ControlInput
                if item.get('workflow_id')
                in ('checkpoint-canny-controlnet-v1', 'checkpoint-canny-controlnet-edge-v2')
                else host.FooocusInput
                if item.get('workflow_id') == 'checkpoint-fooocus-inpaint-v3'
                else host.InpaintFeatherInput
                if item.get('workflow_id') == 'checkpoint-inpaint-feather-v2'
                else host.InpaintInput
                if item.get('workflow_id') == 'checkpoint-inpaint-v1'
                else host.DraftInput
            )
            return schema.model_validate(value).model_dump(mode='json', exclude={'revision'})

        try:
            settings = workflows.extract(item, validate)
        except ValueError as exc:
            raise HTTPException(422, str(exc))
        original = catalog.read(host.DB, settings['engine_url'])
        model = next(
            (value for value in original['models'] if value['name'] == settings['checkpoint']), None
        )
        matches = settings['engine_url'] == host.engine_url()
        checkpoint_status = (
            'unknown'
            if original.get('synced_at') is None or original.get('sync_error')
            else 'available'
            if model and model.get('listed')
            else 'missing'
        )
        warnings = []
        if not matches:
            warnings.append('作品原引擎與目前設定不同；已保留原位址，生成前請先確認引擎設定')
        if checkpoint_status == 'missing':
            warnings.append('原 checkpoint 不在最近同步的模型清單；請先安裝模型或重新同步後確認')
        elif checkpoint_status == 'unknown':
            warnings.append('原引擎模型清單尚未同步或同步失敗；checkpoint 可用性待確認')
        else:
            warnings.append('checkpoint 僅在最近同步清單中，實際可用性將於生成前再次檢查')
        version = item.get('model_version') or '未知'
        if version == '未知':
            warnings.append('原作品模型版本未知，無法確認目前 checkpoint 與原版本一致')
        elif model and model.get('version') and model['version'] != version:
            warnings.append('目前登記的模型版本與原作品不同；已保留原作品版本供比較')
        lora_info = lora_records.restoration(
            host.DB, settings['engine_url'], settings, item.get('lora_metadata')
        )
        warnings.extend(lora_info['warnings'])
        warnings.extend(
            image_workflows.restoration_warnings(host.DB, host.DATA, item.get('reference_metadata'))
        )
        from backend import control_catalog
        from backend import adapter_catalog

        warnings.extend(
            control_catalog.restoration_warnings(
                host.DB, settings['engine_url'], item.get('component_metadata')
            )
        )
        warnings.extend(
            adapter_catalog.restoration_warnings(
                host.DB, settings['engine_url'], item.get('component_metadata')
            )
        )
        return dict(
            artwork_id=str(artwork_id),
            settings=settings,
            model_version=version,
            model_metadata=item.get('model_metadata'),
            lora_metadata=item.get('lora_metadata'),
            runtime_metadata=item.get('runtime_metadata'),
            template_context=item.get('template_context'),
            reference_metadata=item.get('reference_metadata'),
            warnings=warnings,
            **(
                dict(component_metadata=item.get('component_metadata'))
                if item.get('workflow_id')
                in (
                    'checkpoint-canny-controlnet-v1',
                    'checkpoint-canny-controlnet-edge-v2',
                    'checkpoint-ipadapter-reference-v1',
                    'checkpoint-structure-controlnet-v3',
                )
                else {}
            ),
            availability=dict(
                current_engine_url=host.engine_url(),
                engine_matches=matches,
                checkpoint_status=checkpoint_status,
                catalog_synced_at=original.get('synced_at'),
                loras=lora_info['loras'],
                lora_synced_at=lora_info['lora_synced_at'],
            ),
        )

    @app.get('/api/artworks/{artwork_id}/image')
    def image(
        artwork_id: UUID, download: bool = False, thumbnail: bool = False, cover: bool = False
    ):
        item = lookup(artwork_id)
        if (
            cover
            and not (host.DATA / 'artworks' / (item['id'] + '.' + item['extension'])).is_file()
        ):
            raise HTTPException(404, '作品原圖已遺失')
        extension = 'thumb.png' if thumbnail else item['extension']
        target = host.DATA / 'artworks' / (str(artwork_id) + '.' + extension)
        if not target.is_file():
            raise HTTPException(404, '作品檔案已遺失，請從備份還原；生成參數仍保留')
        return FileResponse(
            target,
            media_type='image/png' if thumbnail else item['media_type'],
            filename=target.name if download else None,
            headers={'X-Content-Type-Options': 'nosniff'},
        )

    @app.post('/api/jobs/{job_id}/artworks')
    async def import_outputs(job_id: UUID, index: int | None = None):
        async with import_lock:
            try:
                job = jobs.get(host.DB, str(job_id))
            except KeyError:
                raise HTTPException(404, '找不到任務')
            try:
                sources = gallery.outputs(job)
            except ValueError as exc:
                raise HTTPException(409, str(exc))
            # The gallery imports the entire job. The canvas addresses one recorded output.
            if index is not None:
                if not 0 <= index < len(sources):
                    raise HTTPException(404, '找不到此任務輸出')
                sources = [sources[index]]
            imported, existing, errors = [], [], []
            async with host.http_client(
                timeout=30, trust_env=False, follow_redirects=False
            ) as client:
                for source in sources:
                    artwork_id = gallery.output_id(job, source)
                    try:
                        item = gallery.get(host.DB, artwork_id)
                    except KeyError:
                        item = None
                    if item:
                        existing.append(summary(item))
                        continue
                    try:
                        params = {k: source[k] for k in ('filename', 'subfolder', 'type')}
                        async with client.stream(
                            'GET', job['engine_url'] + '/view', params=params
                        ) as response:
                            if response.status_code == 404:
                                raise ValueError('ComfyUI 輸出檔案已遺失')
                            response.raise_for_status()
                            raw = bytearray()
                            async for chunk in response.aiter_bytes(chunk_size=64 * 1024):
                                if len(raw) + len(chunk) > gallery.MAX_BYTES:
                                    raise ValueError('單張作品不可超過 32 MiB')
                                raw.extend(chunk)
                        item, created = await run_in_threadpool(
                            gallery.save, host.DB, host.DATA / 'artworks', job, source, bytes(raw)
                        )
                        (imported if created else existing).append(summary(item))
                    except httpx.HTTPStatusError:
                        errors.append(
                            dict(
                                source=source,
                                message='ComfyUI 無法提供圖片，請確認原引擎與輸出檔案',
                            )
                        )
                    except httpx.RequestError:
                        errors.append(
                            dict(
                                source=source,
                                message='原 ComfyUI 引擎離線或下載逾時，請稍後重試匯入',
                            )
                        )
                    except ValueError as exc:
                        errors.append(dict(source=source, message=str(exc)))
                    except OSError:
                        errors.append(
                            dict(source=source, message='本機保存失敗，請檢查磁碟空間與寫入權限')
                        )
            return dict(imported=imported, existing=existing, errors=errors)
