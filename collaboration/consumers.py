import json
from typing import Any, Dict

from channels.generic.websocket import AsyncWebsocketConsumer


class ProjectRoomConsumer(AsyncWebsocketConsumer):
    """
    Handles:
    - user join/leave presence
    - cursor movement broadcasting
    - chat messages
    - WebRTC signalling (offer/answer/candidates) via simple relaying
    """

    async def connect(self) -> None:
        self.project_code = self.scope["url_route"]["kwargs"]["project_code"]
        self.group_name = f"project_{self.project_code}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code: int) -> None:
        await self.channel_layer.group_discard(self.group_name, self.channel_name)
        # Notify others that this user went offline if we know their name
        username = self.scope.headers and self._get_username_from_query()
        if username:
            await self.channel_layer.group_send(
                self.group_name,
                {
                    "type": "presence_event",
                    "event": "offline",
                    "username": username,
                },
            )

    async def receive(self, text_data: str | None = None, bytes_data: bytes | None = None) -> None:
        if not text_data:
            return
        try:
            payload = json.loads(text_data)
        except json.JSONDecodeError:
            return

        event_type = payload.get("type")
        payload["project_code"] = self.project_code

        if event_type in {"cursor", "chat", "webrtc", "presence"}:
            await self.channel_layer.group_send(
                self.group_name,
                {
                    "type": "broadcast_event",
                    "payload": payload,
                },
            )

    async def broadcast_event(self, event: Dict[str, Any]) -> None:
        await self.send(text_data=json.dumps(event["payload"]))

    async def presence_event(self, event: Dict[str, Any]) -> None:
        # Kept for potential specialised presence messages
        await self.send(text_data=json.dumps({"type": "presence", **event}))

    def _get_username_from_query(self) -> str | None:
        # Scope's query_string is bytes like: b"username=Alice"
        raw = self.scope.get("query_string") or b""
        try:
            decoded = raw.decode("utf-8")
        except Exception:
            return None
        for part in decoded.split("&"):
            if part.startswith("username="):
                return part.split("=", 1)[1]
        return None

