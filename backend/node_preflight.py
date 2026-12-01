"""Check standard node registration before dispatch, never infer GPU readiness."""

import asyncio
import math

from backend import capabilities


class MissingNodes(ValueError):
    pass


async def check(client, engine_url, workflow, *, checked=()):
    # CheckpointLoaderSimple and KSampler are checked by existing live validation.
    names = sorted(
        {node['class_type'] for node in workflow.values()}
        - {'CheckpointLoaderSimple', 'KSampler'}
        - set(checked)
    )

    async def inspect(name):
        response = await client.get(engine_url + '/object_info/' + name)
        response.raise_for_status()
        if len(response.content) > 1024 * 1024:
            raise ValueError('節點回應過大')
        value = response.json()
        if not isinstance(value, dict):
            raise ValueError('節點清單格式無效')
        if name not in value:
            return name
        definition = value[name]
        if (
            not isinstance(definition, dict)
            or not isinstance(definition.get('input'), dict)
            or not isinstance(definition['input'].get('required'), dict)
        ):
            raise ValueError('節點定義格式無效')
        return None

    # Await every request before closing the HTTP client, including failures.
    results = await asyncio.gather(*(inspect(name) for name in names), return_exceptions=True)
    for value in results:
        if isinstance(value, BaseException):
            raise value
    missing = [value for value in results if value is not None]
    if missing:
        raise MissingNodes('ComfyUI 缺少必要節點：' + '、'.join(missing) + '；尚未提交任務')


async def validate_graph(client, engine_url, graph, *, label, outputs, link_types):
    async def load(kind):
        response = await client.get(engine_url + '/object_info/' + kind)
        response.raise_for_status()
        if len(response.content) > 1024 * 1024:
            raise ValueError(f'{label} 節點定義回應過大')
        payload = response.json()
        if not isinstance(payload, dict) or not isinstance(payload.get(kind), dict):
            raise ValueError(f'ComfyUI 缺少 {label} 必要節點：{kind}')
        return kind, payload[kind]

    kinds = dict.fromkeys(node['class_type'] for node in graph.values())
    results = await asyncio.gather(*(load(kind) for kind in kinds), return_exceptions=True)
    for result in results:
        if isinstance(result, BaseException):
            raise result
    definitions = dict(results)
    for node in graph.values():
        kind, inputs = node['class_type'], node['inputs']
        definition = definitions[kind]
        schema = definition.get('input', {})
        required, optional = schema.get('required'), schema.get('optional', {})
        output_valid = definition.get('output') == outputs[kind]
        if kind == 'SaveImage':
            # New native SaveImage returns its IMAGE; older versions return ().
            output_valid = (
                definition.get('output') in ([], ['IMAGE'])
                and definition.get('output_node') is True
            )
        if (
            not isinstance(required, dict)
            or not isinstance(optional, dict)
            or not set(required) <= set(inputs)
            or not set(inputs) <= set(required) | set(optional)
            or not output_valid
        ):
            raise ValueError(f'{label} 節點介面不相容：{kind}')
        for field, value in inputs.items():
            spec = (required | optional)[field]
            if not isinstance(spec, list) or not spec:
                raise ValueError(f'{label} 輸入定義格式無效：{kind}.{field}')
            expected = spec[0]
            if isinstance(value, list):
                valid = expected == link_types[field]
            elif isinstance(expected, list):
                # Platform-owned image paths are uploaded only after preflight.
                valid = (
                    (type(value) is str and bool(value))
                    if kind == 'LoadImage' and field == 'image'
                    else value in expected
                )
            elif type(value) is str:
                valid = expected == 'STRING'
            elif type(value) in (int, float):
                valid = expected in ('INT', 'FLOAT') and (expected != 'INT' or type(value) is int)
                if len(spec) < 2 or not isinstance(spec[1], dict):
                    valid = False
                else:
                    low, high = spec[1].get('min'), spec[1].get('max')
                    valid = valid and type(low) in (int, float) and type(high) in (int, float)
                    valid = (
                        valid
                        and all(math.isfinite(n) for n in (low, high, value))
                        and low <= value <= high
                    )
            else:
                valid = False
            if not valid:
                raise ValueError(f'{label} 元件或參數不在引擎目前有效範圍：{kind}.{field}')
    capabilities.validate_workflow(graph, capabilities.parse({'KSampler': definitions['KSampler']}))
