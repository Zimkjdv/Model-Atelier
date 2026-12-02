"""Synthetic Krea 2 node definitions for isolated tests."""

from backend import krea2_api
from scripts import flux_fixture


def definitions():
    value = flux_fixture.definitions()
    unet, clip, vae = (item['name'] for item in krea2_api.components())
    value['UNETLoader']['input']['required']['unet_name'] = [[unet]]
    value['VAELoader']['input']['required']['vae_name'] = [[vae]]
    value['CLIPLoader'] = dict(
        input=dict(required=dict(clip_name=[[clip]], type=[['krea2']], device=[['default']])),
        output=['CLIP'],
    )
    value['ConditioningZeroOut'] = dict(
        input=dict(required=dict(conditioning=['CONDITIONING'])), output=['CONDITIONING']
    )
    value['EmptyLatentImage'] = value.pop('EmptySD3LatentImage')
    value['SaveImage']['output'] = []
    return value
