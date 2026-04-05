from django.urls import path

from collaboration import consumers

websocket_urlpatterns = [
    # Project room for cursors, chat, presence, and WebRTC signalling
    path("ws/project/<str:project_code>/", consumers.ProjectRoomConsumer.as_asgi()),
]

