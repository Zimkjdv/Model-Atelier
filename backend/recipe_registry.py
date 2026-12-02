"""Load the versioned recipe index and validate the files it references."""

from functools import cache
import json
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

INDEX = 'simple-recipe-registry.json'
MAX_VERSION = 2**53 - 1
ID = r'^[a-z0-9]+(?:-[a-z0-9]+)*$'


class Recipe(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    id: str = Field(pattern=ID, max_length=100)
    version: int = Field(ge=1, le=MAX_VERSION)
    family: Literal['checkpoint', 'flux', 'reference', 'krea2']
    model_id: str | None = Field(default=None, pattern=ID)
    title: str = Field(min_length=1)
    model: str = Field(min_length=1)
    description: str
    note: str
    reference: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    negative: str
    seed: str = Field(pattern=r'^[0-9]{1,20}$')
    task: Literal['lora', 'reference'] | None = None
    manifest_file: str | None = None
    presetId: str | None = Field(default=None, min_length=1)
    lora_manifest: str | None = None
    reference_manifests: list[str] | None = None

    @property
    def group(self):
        return self.model_id or self.id


def read_model(root, name):
    if not isinstance(name, str) or not re.fullmatch(r'[a-z0-9][a-z0-9_.-]*\.json', name):
        raise ValueError(f'Invalid model JSON filename: {name!r}')
    path = root / 'models' / name
    try:
        value = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError) as exc:
        raise ValueError(f'models/{name}: {exc}') from exc
    if not isinstance(value, dict):
        raise ValueError(f'models/{name}: expected a JSON object')
    return value


def version_one(value, source):
    version = value.get('schema_version')
    if type(version) is not int or version != 1:
        raise ValueError(f'{source}: unsupported schema_version {version!r}')


@cache
def load(root):
    index = read_model(root, INDEX)
    version_one(index, INDEX)
    sources = index.get('sources')
    if not isinstance(sources, list) or not sources:
        raise ValueError(f'{INDEX}: expected a non-empty sources list')
    entries = {}
    manifests = set()
    for name in sources:
        data = read_model(root, name)
        source = f'models/{name}'
        version_one(data, source)
        if not isinstance(data.get('templates'), list):
            raise ValueError(f'{source}: expected a templates list')
        for position, raw in enumerate(data['templates'], 1):
            location = f'{source} template #{position}'
            try:
                entry = Recipe.model_validate(raw)
                key = (entry.id, entry.version)
                if key in entries:
                    raise ValueError(f'duplicate recipe {key}, also in {entries[key][0]}')
                if int(entry.seed) > 2**64 - 1:
                    raise ValueError('seed exceeds the unsigned 64-bit range')
                if entry.family in ('flux', 'krea2'):
                    if entry.task:
                        raise ValueError('component plans do not support style tasks')
                else:
                    if not entry.presetId:
                        raise ValueError('checkpoint recipes require presetId')
                    files = [entry.manifest_file]
                    if entry.task == 'lora':
                        files.append(entry.lora_manifest)
                    if entry.family == 'reference':
                        if entry.task != 'reference' or len(entry.reference_manifests or []) != 2:
                            raise ValueError('reference recipes require two component manifests')
                        files.extend(entry.reference_manifests)
                    elif entry.task == 'reference':
                        raise ValueError('reference tasks require the reference family')
                    for name in files:
                        if name not in manifests:
                            manifest = read_model(root, name)
                            sha256 = manifest.get('sha256')
                            if (
                                not isinstance(manifest.get('filename'), str)
                                or not manifest['filename']
                                or not isinstance(sha256, str)
                                or not re.fullmatch(r'[0-9a-f]{64}', sha256)
                            ):
                                raise ValueError(f'models/{name}: missing filename or SHA256')
                            manifests.add(name)
            except ValueError as exc:
                raise ValueError(f'{location}: {exc}') from exc
            entries[key] = (source, entry)
    latest = {}
    for _, entry in entries.values():
        if entry.id not in latest or entry.version > latest[entry.id].version:
            latest[entry.id] = entry
    groups = {
        (entry.id, entry.family, entry.task) for entry in latest.values() if entry.id == entry.group
    }
    if not any(task is None for _, _, task in groups):
        raise ValueError(f'{INDEX}: expected at least one model group')
    for source, entry in entries.values():
        if (entry.group, entry.family, entry.task) not in groups:
            raise ValueError(
                f'{source}: {entry.id} v{entry.version} has unknown group {entry.group}'
            )
    return entries
