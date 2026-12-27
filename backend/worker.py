import os
from celery import Celery
from processing import execute

celery = Celery("hypecut",broker=os.getenv("REDIS_URL","redis://127.0.0.1:6379/0"))

@celery.task
def process_job(job_id):
    execute(job_id)
