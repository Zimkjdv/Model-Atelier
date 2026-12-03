"""Freeze built-in recipe provenance independently of mutable catalogs and UI labels."""

import hashlib
import json
from copy import deepcopy
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend import krea2_workflows, model_profiles, recipe_registry

ROOT = Path(__file__).resolve().parents[1]


class InvalidSelection(ValueError):
    """A new recipe selection could not be resolved."""


class Selection(BaseModel):
    """Recipe identity carried by requests and frozen snapshots."""

    model_config = ConfigDict(extra='forbid')
    template_id: str = Field(strict=True, max_length=100, pattern=recipe_registry.ID)
    template_version: int = Field(strict=True, ge=1, le=recipe_registry.MAX_VERSION)

    def entry(self):
        key = (self.template_id, self.template_version)
        try:
            return recipe_registry.load(ROOT)[key]
        except ValueError as exc:
            raise InvalidSelection(str(exc)) from exc
        except KeyError as exc:
            raise InvalidSelection(
                f'找不到配方 {self.template_id} v{self.template_version}'
            ) from exc


class PublishedSelection(Selection):
    """For draft writes that require an existing recipe version."""

    @model_validator(mode='after')
    def known_recipe(self):
        self.entry()
        return self


def selection(value):
    if value is None:
        return None
    return Selection.model_validate(value).model_dump(mode='json')


def matches(context, selected):
    return (context.get('selection') if context else None) == selection(selected)


def recipe(selected):
    chosen = Selection.model_validate(selected)
    filename, entry = chosen.entry()
    baseline = dict(prompt=entry.prompt, seed=entry.seed)
    if entry.family == 'krea2':
        width, height = krea2_workflows.SIZES[0]
        baseline.update(width=width, height=height)
        requirements = [
            dict(role=role, expected_sha256=part['sha256'], architecture='krea2')
            for role, part in zip(
                ('diffusion_model', 'text_encoder', 'vae'),
                krea2_workflows.PLAN['components'],
                strict=True,
            )
        ]
        workflow = krea2_workflows.WORKFLOW_ID
    elif entry.family != 'flux':
        manifest = recipe_registry.read_model(ROOT, entry.manifest_file)
        preset = model_profiles.preset(dict(architecture='sdxl', sha256=manifest['sha256']))
        baseline.update(
            preset['settings'],
            negative_prompt=entry.negative,
            loras=[],
            workflow_mode='text2image',
            image_asset_id=None,
            reference_ids=[],
        )
        requirements = [dict(role='checkpoint', sha256=manifest['sha256'], architecture='sdxl')]
        workflow = 'checkpoint-text2image-v1'
        if entry.task == 'lora':
            lora = recipe_registry.read_model(ROOT, entry.lora_manifest)
            baseline['loras'] = [
                dict(name=lora['filename'], enabled=True, strength_model=1.0, strength_clip=1.0)
            ]
            requirements.append(dict(role='lora', sha256=lora['sha256'], architecture='sdxl'))
        elif entry.task == 'reference':
            parts = [recipe_registry.read_model(ROOT, name) for name in entry.reference_manifests]
            baseline.pop('image_asset_id')
            baseline.pop('reference_ids')
            baseline.update(
                reference_mode='style',
                reference_resize='fit',
                reference_weight=0.6,
                reference_start=0.0,
                reference_end=1.0,
                ipadapter_name=parts[0]['filename'],
                clip_vision_name=parts[1]['filename'],
            )
            requirements.extend(
                dict(role=role, sha256=part['sha256'], architecture=kind)
                for part, role, kind in zip(parts, ['ipadapter', 'clip_vision'], ['sdxl', 'other'])
            )
            workflow = 'checkpoint-ipadapter-reference-v1'
    else:
        plan = recipe_registry.read_model(ROOT, 'flux1-schnell-plan.json')
        requirements = [
            dict(role=part['role'], sha256=part['sha256']) for part in plan['components']
        ]
        baseline.update(
            width=512, height=512, steps=4, weight_dtype='fp8_e4m3fn', encoder_device='cpu'
        )
        workflow = 'flux1-schnell-text2image-v1'
    return dict(
        selection=chosen.model_dump(mode='json'),
        title=entry.title,
        model=entry.model,
        family=entry.family,
        source=filename,
        reference=entry.reference,
        quality_note=entry.note,
        workflow_id=workflow,
        baseline=baseline,
        requirements=requirements,
    )


def freeze(selected, settings, metadata, components, workflow_id, loras=None):
    if selected is None:
        return None
    if settings is None:
        raise ValueError('模板來源需要完整創作設定，不能附加到任意原始流程')
    source = recipe(selected)
    is_flux = 'diffusion_model' in settings
    is_krea2 = workflow_id == krea2_workflows.WORKFLOW_ID
    if is_krea2 and source['family'] != 'krea2':
        raise InvalidSelection('起始配方與 Krea 2 工作流程不符')
    if (source['family'] == 'flux') != is_flux or (source['family'] == 'krea2') != is_krea2:
        raise ValueError('模板來源與目前工作流程家族不符')
    if source['family'] == 'reference' and workflow_id != source['workflow_id']:
        raise ValueError('圖片畫風模板需要專用的單張參考流程')
    differences = [key for key, value in source['baseline'].items() if settings.get(key) != value]
    actual_workflow = workflow_id or 'checkpoint-text2image-v1'
    if actual_workflow != source['workflow_id']:
        differences.append('workflow_id')
    actual = {part['role']: part for part in components or []}
    actual['checkpoint'] = metadata or {}
    actual['lora'] = (loras or [{}])[0] if len(loras or []) == 1 else {}
    for part in source['requirements']:
        current = actual.get(part['role'], {})
        if any(current.get(key) != value for key, value in part.items() if key != 'role'):
            differences.append(part['role'])
    digest = hashlib.sha256(
        json.dumps(source, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()
    ).hexdigest()
    return dict(
        schema_version=1,
        origin='builtin_recipe',
        **deepcopy(source),
        recipe_sha256=digest,
        modified=bool(differences),
        changed_fields=sorted(set(differences)),
    )
