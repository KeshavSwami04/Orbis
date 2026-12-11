import os

from celery import Celery
from django.test.signals import setting_changed

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'beacon.settings')

app = Celery('beacon')
app.config_from_object('django.conf:settings', namespace='CELERY')
app.autodiscover_tasks()


def _sync_celery_settings(sender, setting, value, **kwargs):
    if setting.startswith('CELERY_'):
        app.conf[setting[len('CELERY_'):].lower()] = value


setting_changed.connect(_sync_celery_settings)
