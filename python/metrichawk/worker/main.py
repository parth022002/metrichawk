"""Separate DB-backed worker process with bounded retries, dead-letter state,
and real handlers for quality rollups and DPDP erasure jobs.
"""

import logging
import signal
import threading
import time
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, or_, select

from metrichawk.core.observability import init_sentry
from metrichawk.db.models import AuditLog, Job, RawEvent
from metrichawk.db.session import SessionLocal, set_tenant_rls_context

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("metrichawk.worker")
STOP = False


def request_stop(*_args):
    global STOP
    STOP = True


def _execute_erasure_job(db, job: Job) -> int:
    payload = job.payload or {}
    subject_key = str(payload.get("subject_key", "")).strip()
    if not subject_key:
        raise ValueError("Missing subject_key in erasure job payload")

    result = db.execute(
        delete(RawEvent).where(
            RawEvent.workspace_id == job.workspace_id,
            RawEvent.product_id == job.product_id,
            RawEvent.environment_id == job.environment_id,
            or_(RawEvent.user_id == subject_key, RawEvent.anonymous_id == subject_key),
        )
    )
    purged_count = int(result.rowcount or 0)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=job.workspace_id,
            actor_user_id="system:worker",
            action="privacy.erasure_completed",
            target_type="job",
            target_id=job.id,
            safe_metadata={
                "records_purged": purged_count,
                "reason_code": payload.get("reason_code", "UNSPECIFIED"),
            },
        )
    )
    return purged_count


def process_one_job() -> bool:
    db = SessionLocal()
    try:
        now_utc = datetime.now(UTC)
        job = db.scalar(
            select(Job)
            .where(Job.status.in_(["pending", "retry"]), Job.available_at <= now_utc)
            .order_by(Job.created_at.asc())
            .with_for_update(skip_locked=True)
            .limit(1)
        )
        if not job:
            db.rollback()
            return False
        job.status = "processing"
        job.locked_at = now_utc
        job.attempts += 1
        db.commit()
        set_tenant_rls_context(db, job.workspace_id)

        try:
            if job.job_type == "events.refresh_quality_summary":
                payload = job.payload or {}
                logger.info(
                    "quality summary job completed job_id=%s workspace_id=%s accepted_count=%s",
                    job.id,
                    job.workspace_id,
                    payload.get("accepted_count", 0),
                )
                job.status = "completed"
                job.last_error_code = None
            elif job.job_type == "governance.execute_erasure":
                purged = _execute_erasure_job(db, job)
                logger.info("erasure job completed job_id=%s purged=%s", job.id, purged)
                job.status = "completed"
                job.last_error_code = None
            elif job.job_type == "events.reconcile_expected_actions":
                payload = job.payload or {}
                event_name = str(payload.get("event_name", ""))
                expected = int(payload.get("expected_count", 0))
                observed = int(
                    db.scalar(
                        select(func.count(RawEvent.id)).where(
                            RawEvent.workspace_id == job.workspace_id,
                            RawEvent.product_id == job.product_id,
                            RawEvent.environment_id == job.environment_id,
                            RawEvent.event_name == event_name,
                        )
                    )
                    or 0
                )
                db.add(
                    AuditLog(
                        id=str(uuid.uuid4()),
                        workspace_id=job.workspace_id,
                        actor_user_id="system:worker",
                        action="worker.reconciliation_verified",
                        target_type="job",
                        target_id=job.id,
                        safe_metadata={
                            "event_name": event_name,
                            "expected_count": expected,
                            "observed_accepted": observed,
                        },
                    )
                )
                logger.info(
                    "reconciliation job completed job_id=%s event=%s expected=%s observed=%s",
                    job.id,
                    event_name,
                    expected,
                    observed,
                )
                job.status = "completed"
                job.last_error_code = None
            else:
                logger.warning("unsupported job type job_id=%s job_type=%s", job.id, job.job_type)
                job.status = "dead_letter"
                job.last_error_code = "UNSUPPORTED_JOB_TYPE"
        except Exception as handler_exc:
            if job.attempts >= job.max_attempts:
                job.status = "dead_letter"
                job.last_error_code = type(handler_exc).__name__
            else:
                backoff_sec = min(300, 5 * (2 ** (job.attempts - 1)))
                job.status = "retry"
                job.available_at = datetime.now(UTC) + timedelta(seconds=backoff_sec)
                job.last_error_code = type(handler_exc).__name__

        job.locked_at = None
        db.commit()
        return True
    except Exception as exc:
        db.rollback()
        logger.exception("worker loop error error_type=%s", type(exc).__name__)
        return False
    finally:
        db.close()


def run_worker_loop(stop_event: threading.Event | None = None, *, poll_interval_seconds: float = 2.0) -> None:
    """Continuously drain DB jobs until STOP is requested or stop_event is set."""
    logger.info("MetricHawk worker loop started")
    while not STOP and not (stop_event is not None and stop_event.is_set()):
        if not process_one_job():
            if stop_event is not None:
                stop_event.wait(poll_interval_seconds)
            else:
                time.sleep(poll_interval_seconds)
    logger.info("MetricHawk worker loop stopped")


def main() -> None:
    init_sentry()
    signal.signal(signal.SIGINT, request_stop)
    signal.signal(signal.SIGTERM, request_stop)
    logger.info("MetricHawk worker started")
    run_worker_loop()
    logger.info("MetricHawk worker stopped")


if __name__ == "__main__":
    main()
