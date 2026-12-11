from django.urls import path

from .consumers import OrbisLiveConsumer

websocket_urlpatterns = [
    path('ws/live/<uuid:user_id>/', OrbisLiveConsumer.as_asgi()),
]
