"""Dispatch a validated, reserved workflow to its original ComfyUI engine."""

from uuid import UUID

import httpx

from backend import compute_lease, jobs


async def submit(host, client, job, *, fail, reject, unknown_message):
    """Use the saved graph and update only the submitting revision.

    Each caller supplies its failure mapping. A lost or invalid receipt leaves the
    request available for reconciliation by its original UUID.
    """
    job_id = job['id']
    engine_url = job['engine_url']
    try:
        async with compute_lease.dispatch(host.ROOT, engine_url):
            response = await client.post(
                engine_url + '/prompt',
                json=dict(
                    prompt=job['workflow'],
                    prompt_id=job_id,
                    client_id=job_id,
                    extra_data=dict(model_atelier_job_id=job_id),
                ),
            )
        if response.status_code == 400:
            try:
                rejected = response.json()
            except ValueError:
                rejected = dict(http_status=400, body=response.text)
            return reject(rejected)
        response.raise_for_status()
        receipt = response.json()
        prompt_id = receipt['prompt_id']
        if not isinstance(prompt_id, str):
            raise ValueError('ComfyUI prompt_id must be a UUID string')
        prompt_id = str(UUID(prompt_id))
    except compute_lease.ComputeBusy as exc:
        return fail(409, str(exc), 'training_busy')
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return jobs.compare_update(host.DB, job, status='unknown', error=unknown_message)[0]
    return jobs.compare_update(
        host.DB, job, status='queued', prompt_id=prompt_id, submission=receipt
    )[0]
