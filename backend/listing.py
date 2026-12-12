"""Bounded snapshot membership over legacy JSON records; no data migration.

Only keys are cached. Each page projects small SQL summaries, and mutable
details are always read afresh. Cache eviction/expiry is explicit to clients.
"""

from collections import OrderedDict
from contextlib import closing
from dataclasses import dataclass
import json
import sqlite3
import threading
import time
from uuid import uuid4

MAX_KEYS = 50000
TTL = 600
JOB_ROWS = " FROM settings WHERE key GLOB 'job:*' AND "
ACTIVE_JOB = (
    "COALESCE(json_extract(value,'$.status'),'unknown') "
    "NOT IN ('completed','failed','cancelled','stopped')"
)


class ListingError(ValueError):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


@dataclass
class Snapshot:
    keys: tuple[str, ...]
    query: tuple
    expires: float
    models: list[str]
    all_total: int


class Pager:
    def __init__(self, path, clock=time.monotonic):
        self.path, self.clock = path, clock
        self.snapshots = OrderedDict()
        self.lock = threading.Lock()

    def page(
        self,
        kind,
        *,
        limit=40,
        cursor=None,
        q='',
        scope='active',
        favorites_only=False,
        model='',
        status='',
        workflow='all',
        purpose='',
        sort='latest',
    ):
        if kind not in ('artworks', 'jobs', 'assets') or not 1 <= limit <= 100:
            raise ListingError(422, '不支援的清單或頁面大小')
        if sort not in ('latest', 'oldest', 'rating', 'model'):
            raise ListingError(422, '不支援的排序')
        query = (
            kind,
            limit,
            q.strip().casefold(),
            scope,
            favorites_only,
            model,
            status,
            workflow,
            purpose,
            sort,
        )
        with self.lock:
            now = self.clock()
            for key in list(self.snapshots):
                if self.snapshots[key].expires <= now:
                    del self.snapshots[key]
            if cursor:
                try:
                    token, raw_offset = cursor.split(':')
                    offset = int(raw_offset)
                    if offset < 0 or str(offset) != raw_offset:
                        raise ValueError()
                except (ValueError, AttributeError):
                    raise ListingError(400, '清單游標無效')
                snapshot = self.snapshots.get(token)
                if snapshot is None:
                    raise ListingError(410, '清單已過期，請重新整理取得最新清單')
                if (
                    snapshot.query != query
                    or offset >= max(1, len(snapshot.keys))
                    or offset % limit
                ):
                    raise ListingError(409, '清單條件已變更或游標無效，請重新整理')
                self.snapshots.move_to_end(token)
            else:
                snapshot = self._snapshot(query, now)
                token, offset = str(uuid4()), 0
                while self.snapshots and (
                    len(self.snapshots) >= 8
                    or sum(len(v.keys) for v in self.snapshots.values()) + len(snapshot.keys)
                    > MAX_KEYS
                ):
                    self.snapshots.popitem(last=False)
                self.snapshots[token] = snapshot
        page_keys = snapshot.keys[offset : offset + limit]
        items, missing = self._summaries(kind, page_keys)
        return dict(
            items=items,
            missing_ids=missing,
            total=len(snapshot.keys),
            all_total=snapshot.all_total,
            offset=offset,
            limit=limit,
            next_cursor=f'{token}:{offset + limit}'
            if offset + limit < len(snapshot.keys)
            else None,
            previous_cursor=f'{token}:{max(0, offset - limit)}' if offset else None,
            models=snapshot.models[:500],
            models_truncated=len(snapshot.models) > 500,
        )

    def _snapshot(self, query, now):
        kind, limit, q, scope, favorite, model, status, workflow, purpose, sort = query
        prefix = {'artworks': 'artwork', 'jobs': 'job', 'assets': 'asset'}[kind]
        clauses, values = ['key GLOB ?'], [prefix + ':*']
        if kind != 'jobs' and scope != 'all':
            clauses.append("COALESCE(json_extract(value,'$.archived'),0)=?")
            values.append(int(scope == 'archived'))
        if favorite:
            clauses.append("json_extract(value,'$.favorite')=1")
        if model:
            clauses.append("json_extract(value,'$.checkpoint')=?")
            values.append(model)
        if status:
            clauses.append("json_extract(value,'$.status')=?")
            values.append(status)
        if purpose:
            clauses.append("COALESCE(json_extract(value,'$.purpose'),'unspecified')=?")
            values.append(purpose)
        if workflow != 'all':
            families = dict(
                flux=['flux1-schnell-text2image-v1'],
                krea2=['krea2-turbo-text2image-v1'],
                inpaint=[
                    'checkpoint-inpaint-v1',
                    'checkpoint-inpaint-feather-v2',
                    'checkpoint-fooocus-inpaint-v3',
                ],
                control=[
                    'checkpoint-canny-controlnet-v1',
                    'checkpoint-canny-controlnet-edge-v2',
                    'checkpoint-structure-controlnet-v3',
                ],
                reference=['checkpoint-ipadapter-reference-v1'],
            )
            families['flux-addon'] = ['flux1-schnell-lora-v1', 'flux1-schnell-image2image-v1']
            if workflow == 'checkpoint':
                clauses.append(
                    "COALESCE(json_extract(value,'$.workflow_id'),'') IN ('','checkpoint-image2image-v1')"
                )
            else:
                ids = families[workflow]
                clauses.append(
                    "json_extract(value,'$.workflow_id') IN (" + ','.join('?' for _ in ids) + ')'
                )
                values.extend(ids)
        if q:
            fields = [
                'title',
                'checkpoint',
                'model_version',
                'notes',
                'parameters.prompt',
                'loras',
                'lora_metadata',
            ]
            text = " || ' ' || ".join(
                "COALESCE(json_extract(value,'$." + key + "'),'')" for key in fields
            )
            clauses.append('instr(casefold(' + text + '),?)>0')
            values.append(q)
        date = 'imported_at' if kind == 'artworks' else 'created_at'
        date_order = (
            f"json_extract(value,'$.{date}') {'ASC' if sort == 'oldest' else 'DESC'},key DESC"
        )
        order = date_order
        if kind == 'artworks' and sort == 'model':
            order = "COALESCE(json_extract(value,'$.checkpoint'),'') COLLATE NOCASE," + date_order
        elif kind == 'artworks' and sort == 'rating':
            # Average only explicitly rated dimensions; unobserved/null is never a zero rating.
            score = "(SELECT AVG(CAST(r.value AS REAL)) FROM json_each(COALESCE(json_extract(settings.value,'$.ratings'),'{}')) AS r WHERE r.type IN ('integer','real'))"
            order = score + ' DESC,' + date_order
        with closing(sqlite3.connect(self.path)) as db:
            db.create_function(
                'casefold', 1, lambda value: str(value).casefold(), deterministic=True
            )
            # A read transaction fixes membership and metadata at the same point.
            db.execute('BEGIN')
            all_total = db.execute(
                'SELECT COUNT(*) FROM settings WHERE key GLOB ?', (prefix + ':*',)
            ).fetchone()[0]
            rows = db.execute(
                'SELECT key FROM settings WHERE '
                + ' AND '.join(clauses)
                + ' ORDER BY '
                + order
                + ' LIMIT ?',
                values + [MAX_KEYS + 1],
            ).fetchall()
            if len(rows) > MAX_KEYS:
                raise ListingError(413, '符合項目超過 50,000 筆，請縮小搜尋或篩選')
            models = (
                [
                    row[0]
                    for row in db.execute(
                        "SELECT DISTINCT json_extract(value,'$.checkpoint') FROM settings WHERE key GLOB 'artwork:*' AND json_extract(value,'$.checkpoint') IS NOT NULL ORDER BY 1 LIMIT 501"
                    )
                ]
                if kind == 'artworks'
                else []
            )
        return Snapshot(tuple(row[0] for row in rows), query, now + TTL, models, all_total)

    @staticmethod
    def _count_active_jobs(db):
        return db.execute('SELECT COUNT(*)' + JOB_ROWS + ACTIVE_JOB).fetchone()[0]

    def active_job_count(self):
        with closing(sqlite3.connect(self.path)) as db:
            return self._count_active_jobs(db)

    def job_overview(self, active_page=1):
        order = " ORDER BY json_extract(value,'$.created_at') DESC, key DESC"
        limit = 20
        with closing(sqlite3.connect(self.path)) as db:
            db.execute('BEGIN')
            count = self._count_active_jobs(db)
            last_page = max(1, (count + limit - 1) // limit)
            active_page = last_page if active_page == 'last' else min(active_page, last_page)
            active_keys = [
                row[0]
                for row in db.execute(
                    'SELECT key' + JOB_ROWS + ACTIVE_JOB + order + ' LIMIT ? OFFSET ?',
                    (limit, (active_page - 1) * limit),
                )
            ]
            recent_keys = []
            if active_page == 1:
                recent_keys = [
                    row[0]
                    for row in db.execute(
                        'SELECT key' + JOB_ROWS + 'NOT (' + ACTIVE_JOB + ')' + order + ' LIMIT 10'
                    )
                ]
            items, _ = self._summaries('jobs', active_keys + recent_keys, db=db)
        for item in items:
            if item['status'] is None:
                item['status'] = 'unknown'
        return dict(items=items, active_total=count, active_page=active_page, active_limit=limit)

    def _summaries(self, kind, keys, *, db=None):
        if not keys:
            return [], []
        common = ['id', 'title', 'created_at', 'revision']
        fields = {
            'artworks': common
            + [
                'job_id',
                'checkpoint',
                'model_version',
                'workflow_id',
                'width',
                'height',
                'size',
                'extension',
                'imported_at',
                'favorite',
                'archived',
            ],
            'jobs': common
            + [
                'prompt_id',
                'checkpoint',
                'workflow_id',
                'engine_url',
                'status',
                'error',
                'failure_info',
                'progress',
                'updated_at',
            ],
            'assets': common + ['width', 'height', 'size', 'archived', 'purpose', 'sha256'],
        }[kind]
        projection = ','.join(f"'{key}',json_extract(value,'$.{key}')" for key in fields)
        if kind == 'artworks':
            ratings = ['prompt_adherence', 'character_consistency', 'visual_style', 'composition']
            projection += (
                ", 'ratings',json_object("
                + ','.join(f"'{key}',json_extract(value,'$.ratings.{key}')" for key in ratings)
                + ')'
            )
            projection += ", 'notes',substr(COALESCE(json_extract(value,'$.notes'),''),1,160)"
            projection += (
                ", 'notes_truncated',length(COALESCE(json_extract(value,'$.notes'),''))>160"
            )
        if kind == 'assets':
            projection += ", 'preprocessing',CASE WHEN json_type(value,'$.preprocessing')='object' THEN json_object('version',json_extract(value,'$.preprocessing.version'),'library_version',json_extract(value,'$.preprocessing.library_version')) ELSE NULL END"
        if db is None:
            with closing(sqlite3.connect(self.path)) as connection:
                return self._summaries(kind, keys, db=connection)
        rows = db.execute(
            'SELECT key,json_object('
            + projection
            + ') FROM settings WHERE key IN ('
            + ','.join('?' for _ in keys)
            + ')',
            keys,
        ).fetchall()
        by_key = {key: json.loads(raw) for key, raw in rows}
        for item in by_key.values():
            if kind == 'assets' and item['purpose'] is None:
                item['purpose'] = 'unspecified'
            for field in ['revision', 'favorite', 'archived']:
                if field in item and item[field] is None:
                    item[field] = 0
        return [by_key[key] for key in keys if key in by_key], [
            key.split(':', 1)[1] for key in keys if key not in by_key
        ]
