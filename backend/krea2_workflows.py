"""Fixed Krea 2 Turbo text-to-image graph and its versioned settings."""

import json
from pathlib import Path

WORKFLOW_ID = 'krea2-turbo-text2image-v1'
PLAN = json.loads(
    (Path(__file__).resolve().parents[1] / 'models/krea2-turbo-plan.json').read_text(
        encoding='utf-8'
    )
)
COMPONENTS = PLAN['components']
SAMPLING = {key: PLAN['generation'][key] for key in ('steps', 'cfg', 'sampler_name', 'scheduler')}
SIZES = tuple(map(tuple, PLAN['generation']['sizes']))


def build_workflow(prompt, seed, width, height, prefix='ModelAtelier'):
    unet, clip, vae = (Path(row['path']).name for row in COMPONENTS)
    nodes = [
        ('UNETLoader', dict(unet_name=unet, weight_dtype='default')),
        ('CLIPLoader', dict(clip_name=clip, type='krea2', device='default')),
        ('VAELoader', dict(vae_name=vae)),
        ('CLIPTextEncode', dict(clip=['2', 0], text=prompt)),
        ('ConditioningZeroOut', dict(conditioning=['4', 0])),
        ('EmptyLatentImage', dict(width=width, height=height, batch_size=1)),
        (
            'KSampler',
            dict(
                model=['1', 0],
                positive=['4', 0],
                negative=['5', 0],
                latent_image=['6', 0],
                seed=int(seed),
                steps=SAMPLING['steps'],
                cfg=SAMPLING['cfg'],
                sampler_name=SAMPLING['sampler_name'],
                scheduler=SAMPLING['scheduler'],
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
