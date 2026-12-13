from collections import defaultdict

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self.user_sockets: dict[int, set[WebSocket]] = defaultdict(set)
        self.typing: dict[int, set[int]] = defaultdict(set)  # conversation_id -> user_ids

    async def connect(self, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.user_sockets[user_id].add(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket) -> None:
        sockets = self.user_sockets.get(user_id)
        if sockets and websocket in sockets:
            sockets.remove(websocket)
        if sockets is not None and not sockets:
            self.user_sockets.pop(user_id, None)
        for conv_id, users in list(self.typing.items()):
            users.discard(user_id)
            if not users:
                self.typing.pop(conv_id, None)

    def is_online(self, user_id: int) -> bool:
        return bool(self.user_sockets.get(user_id))

    async def send_to_user(self, user_id: int, payload: dict) -> None:
        dead: list[WebSocket] = []
        for ws in list(self.user_sockets.get(user_id, set())):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(user_id, ws)

    async def send_to_users(self, user_ids: list[int], payload: dict, exclude: int | None = None) -> None:
        for uid in user_ids:
            if exclude is not None and uid == exclude:
                continue
            await self.send_to_user(uid, payload)


manager = ConnectionManager()
