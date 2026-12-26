
import asyncio
import base64
import json
import os

from dotenv import load_dotenv
from channels.generic.websocket import AsyncWebsocketConsumer
from google import genai
from google.genai import types

load_dotenv()

GEMINI_MODEL = "gemini-transcribe-live-1"

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY"),
    http_options={
        "api_version": "v1beta",
        "base_url": "https://generativelanguage.googleapis.com",
    },
)

async def translate_to_english(text):
    try:
        response = await client.aio.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=(
                "Translate the following speech transcription into natural "
                "English. Preserve the original meaning and names. "
                "Return only the English translation, without explanations.\n\n"
                f"Text: {text}"
            ),
        )

        return (response.text or "").strip()

    except Exception as e:
        print("TRANSLATION ERROR:", repr(e))
        return ""



class TranscriptionConsumer(AsyncWebsocketConsumer):

    async def connect(self):
        self.session = None
        self.live_context = None
        self.receive_task = None
        self.is_stopping = False

        await self.accept()
        print("FRONTEND WEBSOCKET CONNECTED")

    async def disconnect(self, close_code):
        print("FRONTEND WEBSOCKET DISCONNECTED:", close_code)

        if self.receive_task and not self.receive_task.done():
            self.receive_task.cancel()

        if self.live_context:
            try:
                await self.live_context.__aexit__(None, None, None)
            except Exception as e:
                print("GEMINI SESSION CLOSE ERROR:", e)

        self.session = None
        self.live_context = None

    async def receive(self, text_data=None, bytes_data=None):
        try:
            data = json.loads(text_data)

            message_type = data.get("type")

            if message_type == "start":
                await self.start_gemini_session()

            elif message_type == "audio":
                await self.send_audio(data.get("audio", ""))

            elif message_type == "stop":
                await self.stop_gemini_session()

        except Exception as e:
            print("WEBSOCKET RECEIVE ERROR:", repr(e))

            await self.send_json({
                "status": "ERROR",
                "message": str(e),
            })

    async def start_gemini_session(self):
        try:
            if self.session:
                return

            self.is_stopping = False

            config = types.LiveConnectConfig(
                response_modalities=["TEXT"],
                input_audio_transcription=types.AudioTranscriptionConfig(language_codes=["kn-IN","hi-IN","en-IN"]),
            )

            self.live_context = client.aio.live.connect(
                model=GEMINI_MODEL,
                config=config,
            )

            self.session = await self.live_context.__aenter__()

            print("CONNECTED TO GEMINI LIVE")

            self.receive_task = asyncio.create_task(
                self.receive_transcriptions()
            )

            await self.send_json({
                "status": "SERVER_READY",
            })

        except Exception as e:
            print("GEMINI CONNECTION ERROR:", repr(e))

            await self.send_json({
                "status": "ERROR",
                "message": str(e),
            })

    async def send_audio(self, audio_base64):
        if not self.session or self.is_stopping:
            return

        try:
            audio_bytes = base64.b64decode(audio_base64)

            await self.session.send_realtime_input(
                audio=types.Blob(
                    data=audio_bytes,
                    mime_type="audio/pcm;rate=16000",
                )
            )

        except Exception as e:
            print("AUDIO SEND ERROR:", repr(e))

            await self.send_json({
                "status": "ERROR",
                "message": str(e),
            })

    async def receive_transcriptions(self):
        try:
            while self.session:
                async for response in self.session.receive():
                    print("GEMINI RESPONSE:", response)

                    server_content = response.server_content

                    if not server_content:
                        continue

                    transcription = server_content.input_transcription

                    if transcription and transcription.text:
                        text = transcription.text.strip()
                        
                        print("TRANSCRIPTION FINISHED:",getattr(transcription, "finished", False))

                        if text:
                            print("TRANSCRIPTION RECEIVED:", text)
                            

                            await self.send_json({
                                "status": "TRANSCRIPTION",
                                "text": text,
                                "completed": True,
                            })
                            #Translate finalized transcription
                            print("STARTING ENGLISH TRANSLATION...")
                            
                            translated_text= await translate_to_english(text)
                            print("TRANSLATED TEXT:", translated_text)
                            if translated_text:
                                await self.send_json({
                                        "status": "TRANSLATION",
                                        "original_text": text,
                                        "translated_text": translated_text,
                                    })
                            else:
                                print("TRANSLATION RESULT IS EMPTY")

        except asyncio.CancelledError:
            pass

        except Exception as e:
            print("GEMINI RECEIVE ERROR:", repr(e))

            if not self.is_stopping:
                await self.send_json({
                    "status": "ERROR",
                    "message": str(e),
                })

    async def stop_gemini_session(self):
        if not self.session:
            await self.send_json({
                "status": "Transcription complete",
            })
            return

        self.is_stopping = True

        try:
            await self.session.send_realtime_input(
                audio_stream_end=True
            )

        except Exception as e:
            print("AUDIO STREAM END ERROR:", repr(e))

        # Give Gemini a short opportunity to deliver the final transcript.
        if self.receive_task and not self.receive_task.done():
            try:
                await asyncio.wait_for(
                    asyncio.shield(self.receive_task),
                    timeout=5,
                )
            except asyncio.TimeoutError:
                self.receive_task.cancel()
            except Exception as e:
                print("FINAL TRANSCRIPTION ERROR:", repr(e))

        await self.send_json({
            "status": "Transcription complete",
        })

        try:
            if self.live_context:
                await self.live_context.__aexit__(None, None, None)
        except Exception as e:
            print("GEMINI SESSION CLOSE ERROR:", repr(e))

        self.session = None
        self.live_context = None
        self.receive_task = None

    async def send_json(self, data):
        await self.send(text_data=json.dumps(data))
