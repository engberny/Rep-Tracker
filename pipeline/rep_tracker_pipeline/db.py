"""Database helpers shared by every importer."""

from __future__ import annotations

import os
from contextlib import contextmanager
from typing import Iterator

import psycopg


def connect() -> psycopg.Connection:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit(
            "DATABASE_URL is not set. Use the Supabase connection string "
            "(Project Settings > Database > Connection string, session pooler)."
        )
    return psycopg.connect(url)


@contextmanager
def import_run(conn: psycopg.Connection, source_key: str) -> Iterator[dict]:
    """Record an import run in import_runs; the body sets stats['rows']."""
    with conn.cursor() as cur:
        cur.execute("select id from public.data_sources where key = %s", (source_key,))
        row = cur.fetchone()
        if row is None:
            raise SystemExit(f"Unknown data source {source_key!r}; run supabase/seed.sql first.")
        cur.execute(
            "insert into public.import_runs (source_id) values (%s) returning id", (row[0],)
        )
        run_id = cur.fetchone()[0]
    conn.commit()

    stats = {"rows": 0}
    try:
        yield stats
        conn.commit()
    except Exception as exc:
        conn.rollback()
        with conn.cursor() as cur:
            cur.execute(
                "update public.import_runs set status = 'failed', finished_at = now(), error = %s where id = %s",
                (str(exc)[:2000], run_id),
            )
        conn.commit()
        raise
    with conn.cursor() as cur:
        cur.execute(
            "update public.import_runs set status = 'succeeded', finished_at = now(), rows_upserted = %s where id = %s",
            (stats["rows"], run_id),
        )
    conn.commit()
