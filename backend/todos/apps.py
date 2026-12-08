import os
import sys
import logging
from django.apps import AppConfig

logger = logging.getLogger(__name__)


class TodosConfig(AppConfig):
    name = 'todos'

    def ready(self):
        # Start in Django dev reloader (RUN_MAIN='true') or in production Gunicorn (ENABLE_SCHEDULER='true')
        is_dev_reloader = os.environ.get('RUN_MAIN') == 'true'
        is_prod_scheduler = os.environ.get('ENABLE_SCHEDULER', '').lower() in ('true', '1', 'yes')
        if not (is_dev_reloader or is_prod_scheduler):
            return
        if any(cmd in sys.argv for cmd in ['makemigrations', 'migrate', 'test', 'collectstatic', 'send_deadline_reminders']):
            return

        try:
            from apscheduler.schedulers.background import BackgroundScheduler
            from django_apscheduler.jobstores import DjangoJobStore
            from todos.services.reminders import process_due_deadline_reminders

            scheduler = BackgroundScheduler(timezone='UTC')
            scheduler.add_jobstore(DjangoJobStore(), 'default')
            scheduler.add_job(
                process_due_deadline_reminders,
                trigger='interval',
                minutes=5,
                id='send_deadline_reminders_job',
                max_instances=1,
                replace_existing=True,
            )
            scheduler.start()
            logger.info("BeforTym BackgroundScheduler started (5-minute deadline reminder check).")
        except Exception as exc:
            logger.warning("Could not start BackgroundScheduler: %s", exc)
