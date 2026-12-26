
from rest_framework import viewsets
from rest_framework.permissions import AllowAny

from .models import Transcription
from .serializers import TranscriptionSerializer


class TranscriptionViewSet(viewsets.ModelViewSet):
    queryset = Transcription.objects.all().order_by("-created_at")
    serializer_class = TranscriptionSerializer
    permission_classes = [AllowAny]
