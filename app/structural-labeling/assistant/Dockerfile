FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /srv/assistant
COPY app/structural-labeling/assistant/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY app/structural-labeling/assistant/linkoteq ./linkoteq
COPY app/structural-labeling/assistant/worker.py ./worker.py
CMD ["python", "worker.py"]
