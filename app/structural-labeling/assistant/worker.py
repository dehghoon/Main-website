"""Private worker that turns uploaded PDF pages into editable draft proposals."""

from __future__ import annotations

import base64
import hashlib
import argparse
from io import BytesIO
import logging
import os
from pathlib import Path
import tempfile
import time
from urllib.parse import quote

import httpx
from PIL import Image

from linkoteq.analyze import analyze
from linkoteq.geometry import Box, Proposal, suppress_duplicates


LOG = logging.getLogger("structural-labeling-assistant")
VERSION = "linkoteq-auto-assistant-v2-moondream-optional"
VISION_VERSION = "moondream3.1-cloudflare-v1"
VISION_MODEL = "@cf/moondream/moondream3.1-9B-A2B"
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


def cloud_vision_proposals(client: httpx.Client, page) -> list[Proposal]:
    """Use Cloudflare's free Workers AI allocation for a visual detection pass."""
    account_id = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    api_token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    if not account_id and not api_token:
        return []
    if not account_id or not api_token:
        raise RuntimeError("Both CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required for visual detection")

    image = page.image.copy()
    image.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
    buffer = BytesIO()
    image.save(buffer, format="JPEG", quality=78, optimize=True)
    image_data = "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
    endpoint = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{VISION_MODEL}"
    headers = {"Authorization": f"Bearer {api_token}", "Content-Type": "application/json"}
    categories = {
        "column": "structural column or column symbol on a building structural floor plan",
        "beam": "structural beam or girder on a building framing plan",
        "wall": "structural wall or shear wall on a building plan",
    }
    proposals: list[Proposal] = []
    for label, target in categories.items():
        response = client.post(endpoint, headers=headers, json={
            "task": "detect", "image": image_data, "target": target, "max_objects": 150,
        })
        response.raise_for_status()
        payload = response.json()
        if payload.get("success") is False:
            raise RuntimeError(f"Cloudflare vision request failed: {str(payload.get('errors', 'unknown error'))[:240]}")
        result = payload.get("result") or payload.get("data") or {}
        objects = result if isinstance(result, list) else result.get("objects", []) if isinstance(result, dict) else []
        LOG.info(
            "Cloudflare detection label=%s result_type=%s result_keys=%s objects=%d",
            label,
            type(result).__name__,
            sorted(result.keys()) if isinstance(result, dict) else [],
            len(objects) if isinstance(objects, list) else -1,
        )
        accepted = 0
        for item in objects[:150]:
            if not isinstance(item, dict):
                continue
            box = item.get("box") if isinstance(item.get("box"), dict) else item
            # Moondream returns normalized coordinates; Cloudflare's API schema
            # may expose the same corners under either x_min or xmin.
            try:
                x0 = float(box.get("x_min", box.get("xmin")))
                y0 = float(box.get("y_min", box.get("ymin")))
                x1 = float(box.get("x_max", box.get("xmax")))
                y1 = float(box.get("y_max", box.get("ymax")))
                score = float(item.get("score", 0.5))
            except (TypeError, ValueError):
                continue
            if max(abs(x0), abs(y0), abs(x1), abs(y1)) > 1.0001:
                continue
            x0, x1 = sorted((x0 * page.width, x1 * page.width))
            y0, y1 = sorted((y0 * page.height, y1 * page.height))
            if x0 < 0 or y0 < 0 or x1 > page.width or y1 > page.height or x1 - x0 < 0.5 or y1 - y0 < 0.5:
                continue
            proposals.append(Proposal(
                label=label,
                box=Box.corners_box(x0, y0, x1, y1),
                score=max(0.0, min(score, 0.75)),
                evidence=f"Cloudflare Moondream visual detection: {target}",
                member=label.title(),
            ))
            accepted += 1
        LOG.info("Cloudflare detections accepted label=%s count=%d", label, accepted)
    return proposals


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
            visual = cloud_vision_proposals(client, result)
            if visual:
                result.proposals = suppress_duplicates([*result.proposals, *visual])
            annotations = convert_proposals(result, transform)
        rpc(client, "labeling_finish_auto_label_job", {
            "p_job_id": job_id,
            "p_annotations": annotations,
            "p_worker_version": f"{VERSION}+{VISION_VERSION if visual else 'heuristics-only'}",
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
