import os

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "voxflow_backend.settings")

from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator

django_asgi_app = get_asgi_application()

from transcriptions.routing import websocket_urlpatterns

router_application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": AllowedHostsOriginValidator(
        URLRouter(websocket_urlpatterns)
    ),
})

async def application(scope, receive, send):
    print(
        f"ASGI DIAGNOSTIC: type={scope['type']} path={scope.get('path')}",
        flush=True,
    )
    await router_application(scope, receive, send)