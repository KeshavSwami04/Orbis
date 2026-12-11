from channels.generic.websocket import AsyncJsonWebsocketConsumer


class OrbisLiveConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.joined_group = False
        self.user_id = str(self.scope['url_route']['kwargs']['user_id'])
        self.group_name = f'user_{self.user_id}'

        user = self.scope.get('user')
        if not user or not getattr(user, 'is_authenticated', False):
            await self.close(code=4401)
            return

        if str(getattr(user, 'id', '')) != self.user_id:
            await self.close(code=4403)
            return

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        self.joined_group = True
        await self.accept()

    async def disconnect(self, close_code):
        if getattr(self, 'joined_group', False) and getattr(self, 'group_name', None):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)
            self.joined_group = False

    async def receive_json(self, content, **kwargs):
        if content.get('type') == 'heartbeat':
            await self.send_json({'type': 'heartbeat_ack'})

    async def query_update(self, event):
        await self.send_json(event['data'])
