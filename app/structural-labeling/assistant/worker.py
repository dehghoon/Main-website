"""Private worker that turns uploaded PDF pages into editable draft proposals."""

from __future__ import annotations

import hashlib
import argparse
import logging
import os
from pathlib import Path
import tempfile
import time
from urllib.parse import quote

import httpx

from linkoteq.analyze import analyze


LOG = logging.getLogger("structural-labeling-assistant")
VERSION = "linkoteq-auto-assistant-v1"
BUCKET = "structural-labeling-sources"
MAX_PDF_BYTES = 50 * 1024 * 1024
MAX_ANNOTATIONS = 1500


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Required environment variable is missing: {name}")
    return value


SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
POLL_SECONDS = max(1, min(int(os.environ.get("POLL_SECONDS", "4")), 60))


def headers() -> dict[str, str]:
    return {
        "apikey": SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
    }


def rpc(client: httpx.Client, name: str, payload: dict) -> object:
    response = client.post(f"{SUPABASE_URL}/rest/v1/rpc/{name}", headers=headers(), json=payload)
    response.raise_for_status()
    return response.json()


def download_source(
    client: httpx.Client, storage_path: str, expected_sha256: str, destination: Path
) -> None:
    encoded = quote(storage_path, safe="/")
    url = f"{SUPABASE_URL}/storage/v1/object/authenticated/{BUCKET}/{encoded}"
    digest = hashlib.sha256()
    size = 0
    with client.stream("GET", url, headers=headers()) as response:
        response.raise_for_status()
        with destination.open("wb") as output:
            for chunk in response.iter_bytes(1024 * 1024):
                size += len(chunk)
                if size > MAX_PDF_BYTES:
                    raise ValueError("source_pdf_exceeds_worker_limit")
                digest.update(chunk)
                output.write(chunk)
    if digest.hexdigest() != expected_sha256:
        raise ValueError("source_sha256_mismatch")


def convert_proposals(page, transform: dict) -> list[dict]:
    width = float(transform["effective_page_width_pt"])
    height = float(transform["effective_page_height_pt"])
    tolerance = 0.75
    if abs(page.width - width) > tolerance or abs(page.height - height) > tolerance:
        raise ValueError("assistant_page_geometry_does_not_match_source_transform")
    if int(page.rotation) % 360 != int(transform["page_rotation_deg"]) % 360:
        raise ValueError("assistant_page_rotation_does_not_match_source_transform")

    annotations: list[dict] = []
    for proposal in page.proposals[:MAX_ANNOTATIONS]:
        if proposal.label not in {"column", "beam", "wall"}:
            continue
        corners = proposal.box.corners()
        xmin = min(point[0] for point in corners)
        ymin = min(point[1] for point in corners)
        xmax = max(point[0] for point in corners)
        ymax = max(point[1] for point in corners)
        if xmin < 0 or ymin < 0 or xmax > width or ymax > height or xmin >= xmax or ymin >= ymax:
            continue
        annotations.append({
            "annotation_id": proposal.id,
            "class": proposal.label,
            "bbox": {"xmin": xmin, "ymin": ymin, "xmax": xmax, "ymax": ymax},
            "annotation_spec_version": "v0.2",
            "flags": {
                "source": "automatic-assistant",
                "confidence": round(float(proposal.score), 4),
                "evidence": str(proposal.evidence)[:240],
                "member": str(proposal.member)[:120],
                "review_required": True,
            },
        })
    return annotations


def process_job(client: httpx.Client, job: dict) -> None:
    job_id = job["id"]
    candidate_id = job["candidate_id"]
    try:
        if job.get("mime_type") != "application/pdf":
            raise ValueError("automatic_assistant_accepts_pdf_sources_only")
        page_index = int(job["page_index"])
        transform = job["transform_metadata"]
        if page_index < 0 or page_index > 199:
            raise ValueError("page_index_out_of_supported_range")
        with tempfile.TemporaryDirectory(prefix="linkoteq-label-") as temp:
            source = Path(temp) / "source.pdf"
            download_source(client, job["storage_path"], job["source_sha256"], source)
            result = next(analyze(source, pages=[page_index + 1]), None)
            if result is None or result.sha256 != job["source_sha256"]:
                raise ValueError("assistant_page_analysis_failed")
            annotations = convert_proposals(result, transform)
        rpc(client, "labeling_finish_auto_label_job", {
            "p_job_id": job_id,
            "p_annotations": annotations,
            "p_worker_version": VERSION,
            "p_error": None,
        })
        LOG.info("Processed candidate %s page %d (%d proposals)", candidate_id, page_index + 1, len(annotations))
    except Exception as error:  # The failure detail is stored for owner diagnostics.
        detail = f"{type(error).__name__}: {error}"[:500]
        try:
            rpc(client, "labeling_finish_auto_label_job", {
                "p_job_id": job_id,
                "p_annotations": [],
                "p_worker_version": VERSION,
                "p_error": detail,
            })
        except Exception:
            LOG.exception("Could not record failure for auto-label job %s", job_id)
        LOG.warning("Auto-label job %s failed: %s", job_id, detail)


def claim_and_process(client: httpx.Client) -> bool:
    job = rpc(client, "labeling_claim_auto_label_job", {})
    if not isinstance(job, dict) or not job.get("id"):
        return False
    process_job(client, job)
    return True


def main() -> None:
    global SUPABASE_URL, SERVICE_ROLE_KEY
    parser = argparse.ArgumentParser(description="Process automatic structural-labeling jobs.")
    parser.add_argument(
        "--drain",
        action="store_true",
        help="Process queued jobs until the queue is empty, then exit.",
    )
    parser.add_argument(
        "--max-jobs",
        type=int,
        default=40,
        help="Maximum jobs to claim in drain mode (default: 40).",
    )
    args = parser.parse_args()
    if args.max_jobs < 1:
        parser.error("--max-jobs must be greater than zero")

    SUPABASE_URL = env("SUPABASE_URL").rstrip("/")
    SERVICE_ROLE_KEY = env("SUPABASE_SERVICE_ROLE_KEY")
    timeout = httpx.Timeout(connect=15, read=90, write=30, pool=15)
    with httpx.Client(timeout=timeout, follow_redirects=False) as client:
        LOG.info("Automatic assistant worker started (%s)", VERSION)
        if args.drain:
            processed = 0
            while processed < args.max_jobs:
                if not claim_and_process(client):
                    break
                processed += 1
            LOG.info("Drain complete (%d jobs processed)", processed)
            return

        while True:
            try:
                if claim_and_process(client):
                    continue
            except Exception:
                LOG.exception("Auto-label queue poll failed")
            time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))
    main()
