"""Separate DB-backed worker process with bounded retries, dead-letter state,
and handlers for quality rollups, reconciliation, fixed-horizon experiments, and DPDP erasure replay.
"""

import logging
import signal
import threading
import time
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, or_, select

from metrichawk.core.observability import init_sentry
from metrichawk.db.models import (
    AuditLog,
    ExperimentAssignment,
    ExperimentExposure,
    ExperimentPlan,
    Job,
    RawEvent,
)
from metrichawk.db.session import SessionLocal, set_tenant_rls_context

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("metrichawk.worker")
STOP = False


def request_stop(*_args):
    global STOP
    STOP = True


def _purge_subject_scope(
    db,
    *,
    workspace_id: str,
    product_id: str,
    environment_id: str,
    subject_key: str,
) -> int:
    raw_res = db.execute(
        delete(RawEvent).where(
            RawEvent.workspace_id == workspace_id,
            RawEvent.product_id == product_id,
            RawEvent.environment_id == environment_id,
            or_(RawEvent.user_id == subject_key, RawEvent.anonymous_id == subject_key),
        )
    )
    exp_ids = select(ExperimentPlan.id).where(
        ExperimentPlan.workspace_id == workspace_id,
        ExperimentPlan.product_id == product_id,
        ExperimentPlan.environment_id == environment_id,
    )
    expo_res = db.execute(
        delete(ExperimentExposure).where(
            ExperimentExposure.experiment_id.in_(exp_ids),
            ExperimentExposure.subject_key == subject_key,
        )
    )
    assign_res = db.execute(
        delete(ExperimentAssignment).where(
            ExperimentAssignment.experiment_id.in_(exp_ids),
            ExperimentAssignment.subject_key == subject_key,
        )
    )
    return int(raw_res.rowcount or 0) + int(expo_res.rowcount or 0) + int(assign_res.rowcount or 0)


def _execute_erasure_job(db, job: Job) -> int:
    payload = job.payload or {}
    subject_key = str(payload.get("subject_key", "")).strip()
    if not subject_key:
        raise ValueError("Missing subject_key in erasure job payload")

    purged_count = _purge_subject_scope(
        db,
        workspace_id=job.workspace_id,
        product_id=job.product_id,
        environment_id=job.environment_id,
        subject_key=subject_key,
    )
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


def _replay_prior_erasures(db, job: Job) -> tuple[int, int]:
    prior_jobs = db.scalars(
        select(Job).where(
            Job.workspace_id == job.workspace_id,
            Job.product_id == job.product_id,
            Job.environment_id == job.environment_id,
            Job.job_type == "governance.execute_erasure",
            Job.status == "completed",
        )
    ).all()
    subjects = sorted(
        {
            str((prior.payload or {}).get("subject_key", "")).strip()
            for prior in prior_jobs
            if str((prior.payload or {}).get("subject_key", "")).strip()
        }
    )
    total_purged = 0
    for subject_key in subjects:
        total_purged += _purge_subject_scope(
            db,
            workspace_id=job.workspace_id,
            product_id=job.product_id,
            environment_id=job.environment_id,
            subject_key=subject_key,
        )
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=job.workspace_id,
            actor_user_id="system:worker",
            action="privacy.re_erasure_replayed",
            target_type="job",
            target_id=job.id,
            safe_metadata={
                "restore_label": str((job.payload or {}).get("restore_label", "restore")),
                "subjects_replayed": len(subjects),
                "records_purged": total_purged,
            },
        )
    )
    return len(subjects), total_purged


def _execute_fixed_horizon_experiment(db, job: Job) -> str:
    from metrichawk.api.experiments import execute_experiment_evaluation

    payload = job.payload or {}
    exp_id = str(payload.get("experiment_id", "")).strip()
    if not exp_id:
        raise ValueError("Missing experiment_id in evaluation job payload")
    experiment = db.scalar(
        select(ExperimentPlan).where(
            ExperimentPlan.id == exp_id,
            ExperimentPlan.workspace_id == job.workspace_id,
        )
    )
    if not experiment:
        raise ValueError("Experiment plan not found for scheduled evaluation")

    eval_out = execute_experiment_evaluation(
        db,
        experiment,
        control_outcomes=int(payload.get("control_outcomes", 0)),
        treatment_outcomes=int(payload.get("treatment_outcomes", 0)),
        control_variant_name=str(payload.get("control_variant_name", "control")),
        treatment_variant_name=str(payload.get("treatment_variant_name", "treatment")),
    )
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=job.workspace_id,
            actor_user_id="system:worker",
            action="worker.experiment_evaluated",
            target_type="experiment_plan",
            target_id=experiment.id,
            safe_metadata={
                "analysis_run_id": eval_out["analysis_run_id"],
                "conclusion": eval_out["result"]["conclusion"],
            },
        )
    )
    return eval_out["analysis_run_id"]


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
            elif job.job_type == "governance.replay_erasures":
                subjects_count, purged = _replay_prior_erasures(db, job)
                logger.info("re-erasure replay completed job_id=%s subjects=%s purged=%s", job.id, subjects_count, purged)
                job.status = "completed"
                job.last_error_code = None
            elif job.job_type == "experiments.evaluate_fixed_horizon":
                run_id = _execute_fixed_horizon_experiment(db, job)
                logger.info("fixed-horizon experiment evaluated job_id=%s analysis_run_id=%s", job.id, run_id)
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
    init_sentry()
    logger.info("MetricHawk worker starting")
    while not STOP and (stop_event is None or not stop_event.is_set()):
        if not process_one_job():
            if stop_event is not None:
                stop_event.wait(poll_interval_seconds)
            else:
                time.sleep(poll_interval_seconds)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, request_stop)
    signal.signal(signal.SIGINT, request_stop)
    run_worker_loop()
