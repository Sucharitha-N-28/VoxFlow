# VoxFlow – Real-Time Speech-to-Text Application

VoxFlow is an AI-powered real-time speech-to-text application that converts spoken language into text using AI-based speech recognition. It provides an intuitive interface for recording audio, viewing transcriptions, and managing transcription history.

The application supports multilingual transcription testing, including English, Hindi, Hinglish (Hindi-English mixed speech), and Kannada-English mixed speech.

## Features

- Real-time speech-to-text transcription
- AI-powered speech recognition using Gemini Live API
- Multilingual speech testing
- English, Hindi, Hinglish, and Kannada-English support
- Transcription history management
- Create, read, update, and delete (CRUD) transcriptions
- Search functionality for saved transcriptions
- Overview dashboard
- User-friendly interface

## Technology Stack

| Layer | Technology |
|:---|:---|
| Frontend | React.js |
| Frontend Build Tool | Vite |
| Backend | Django |
| API Framework | Django REST Framework |
| Database | PostgreSQL |
| Speech Recognition | Gemini Live API |
| Real-Time Communication | WebSockets |
| Programming Languages | Python, JavaScript |

## Application Modules

### Overview

Provides a centralized dashboard to access the application's transcription functionality.

### Transcriptions

Users can:

- Record audio and generate transcriptions.
- View saved transcription history.
- Search transcription records.
- Edit existing transcription text.
- Delete transcription records.

## System Architecture

VoxFlow follows a client-server architecture.

1. The React frontend captures audio input from the user.
2. Audio is transmitted through the real-time communication layer.
3. The Django backend integrates with the Gemini Live API.
4. Generated transcription text is returned to the frontend.
5. Transcription records are stored in the PostgreSQL database.
6. Users can manage saved transcriptions through the application.

## Installation and Setup

### Prerequisites

Ensure the following are installed:

- Python
- Node.js and npm
- PostgreSQL
- Git
- Gemini API Key

### 1. Clone the Repository

```bash
git clone <repository-url>
cd VoxFlow
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd voxflow_backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate the virtual environment on Windows:

```powershell
venv\Scripts\activate
```

Install the dependencies:

```bash
pip install -r requirements.txt
```

### 3. Configure Environment Variables

Create a `.env` file in the backend directory.

Add the required configuration:

```dotenv
SECRET_KEY=your_django_secret_key
DEBUG=True
DATABASE_NAME=your_database_name
DATABASE_USER=your_database_user
DATABASE_PASSWORD=your_database_password
DATABASE_HOST=localhost
DATABASE_PORT=5432
GEMINI_API_KEY=your_gemini_api_key
```

Replace the placeholder values with your local configuration.

### 4. Run Database Migrations

```bash
python manage.py migrate
```

### 5. Start the Backend Server

```bash
python manage.py runserver
```

The Django development server will run at:

```text
http://127.0.0.1:8000/
```

### 6. Frontend Setup

Open a new terminal and navigate to the frontend directory.

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the Vite development server:

```bash
npm run dev
```

Open the local URL displayed in the terminal to access VoxFlow.

## Environment Variables

Sensitive configuration values should be stored in environment variables.

**Important:** Do not upload API keys, database credentials, or the actual `.env` file to GitHub.

## Use Cases

- Real-time voice-to-text conversion
- Multilingual transcription testing
- Meeting and discussion transcription
- AI-powered productivity applications
- Speech recognition experimentation
- Voice-based data capture

## Future Enhancements

- Support for additional languages
- Export transcriptions to TXT and PDF
- Improved transcription accuracy
- User authentication
- Cloud deployment

## License

This project is intended for educational, development, and research purposes.

---

**VoxFlow – Transforming Speech into Text with AI.**