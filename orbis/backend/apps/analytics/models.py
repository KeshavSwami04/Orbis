import uuid

from django.db import models


class Event(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event_type = models.CharField(max_length=100)
    actor_id = models.UUIDField(null=True, blank=True)
    query_id = models.UUIDField(null=True, blank=True)
    payload = models.JSONField(default=dict)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        app_label = 'analytics'
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['event_type', '-timestamp'], name='analytics_e_event_t_52fb8d_idx'),
            models.Index(fields=['query_id', '-timestamp'], name='analytics_e_query_i_baf7fe_idx'),
        ]
