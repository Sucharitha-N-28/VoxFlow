
import { useState, useEffect, useRef } from "react";
import "./App.css";

const API_URL = const API_URL = "https://voxflow-backend-6oio.onrender.com/api/transcriptions/";
const WS_URL = "wss://voxflow-backend-6oio.onrender.com/ws/transcription/";

function convertToPCM16(input, inputSampleRate, outputSampleRate = 16000) {
  const ratio = inputSampleRate / outputSampleRate;
  const outputLength = Math.floor(input.length / ratio);
  const output = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.floor((i + 1) * ratio);
    let sum = 0;
    let count = 0;

    for (let j = start; j < end && j < input.length; j++) {
      sum += input[j];
      count++;
    }

    let sample = count > 0 ? sum / count : 0;
    sample = Math.max(-1, Math.min(1, sample));
    output[i] = sample < 0 ? sample * 32768 : sample * 32767;
  }

  return output;
}

function pcmToBase64(pcmData) {
  const bytes = new Uint8Array(pcmData.buffer);
  let binary = "";

  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary);
}

function App() {
  const [transcriptions, setTranscriptions] = useState([]);
  const [translatedTranscript, setTranslatedTranscript] = useState("");
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [recording, setRecording] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [status, setStatus] = useState("Ready to start transcription");
  const [error, setError] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [editedText, setEditedText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [activePage, setActivePage] = useState("Overview");

  const socketRef = useRef(null);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const processorRef = useRef(null);
  const sourceRef = useRef(null);
  const interimTranscriptRef = useRef("");

  const fetchTranscriptions = async () => {
    try {
      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error("Failed to fetch transcriptions");
      }

      const data = await response.json();
      setTranscriptions(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    fetchTranscriptions();

    return () => {
      if (socketRef.current) {
        socketRef.current.close();
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      setError("");
      setTranscript("");
      setInterimTranscript("");
      setTranslatedTranscript("");
      interimTranscriptRef.current = "";

      setStopping(false);
      setStatus("Requesting microphone permission...");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      streamRef.current = stream;

      const socket = new WebSocket(WS_URL);
      socketRef.current = socket;

      socket.onopen = async () => {
        socket.send(JSON.stringify({ type: "start" }));

        const audioContext = new AudioContext();
        audioContextRef.current = audioContext;

        await audioContext.resume();

        const source = audioContext.createMediaStreamSource(stream);
        sourceRef.current = source;

        const processor = audioContext.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          if (socket.readyState !== WebSocket.OPEN || stopping) {
            return;
          }

          const inputData = event.inputBuffer.getChannelData(0);

          const pcmData = convertToPCM16(
            inputData,
            audioContext.sampleRate,
            16000
          );

          const audioBase64 = pcmToBase64(pcmData);

          socket.send(
            JSON.stringify({
              type: "audio",
              audio: audioBase64,
            })
          );
        };

        source.connect(processor);
        processor.connect(audioContext.destination);

        setRecording(true);
        setStatus("Recording and transcribing...");
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.status === "TRANSCRIPTION" && data.text) {
            const text = data.text.trim();

            if (data.completed === true) {
              setTranscript((previous) =>
                previous ? `${previous} ${text}` : text
              );

              interimTranscriptRef.current = "";
              setInterimTranscript("");
            } else {
              interimTranscriptRef.current = text;
              setInterimTranscript(text);
            }
          }

          if (data.status === "TRANSLATION" && data.translated_text) {
            const translatedText = data.translated_text.trim();

            if (translatedText) {
              setTranslatedTranscript((previous) =>
                previous
                  ? `${previous} ${translatedText}`
                  : translatedText
              );
            }
          }

          if (data.status === "Transcription complete") {
            const finalInterim = interimTranscriptRef.current.trim();

            if (finalInterim) {
              setTranscript((previous) =>
                previous
                  ? `${previous} ${finalInterim}`
                  : finalInterim
              );
            }

            interimTranscriptRef.current = "";
            setInterimTranscript("");

            setRecording(false);
            setStopping(false);
            setStatus("Transcription complete");

            if (socket.readyState === WebSocket.OPEN) {
              socket.close();
            }
          }

          if (data.status === "ERROR") {
            setError(data.message || "Transcription error");
            setStatus("An error occurred");
            setRecording(false);
            setStopping(false);
          }

          if (data.status === "SERVER_READY") {
            setStatus("Recording and transcribing...");
          }
        } catch (error) {
          console.error("WEBSOCKET MESSAGE ERROR:", error);
        }
      };

      socket.onerror = () => {
        setError("WebSocket connection failed.");
        setStatus("Connection error");
        setRecording(false);
        setStopping(false);
      };

      socket.onclose = () => {
        setRecording(false);
        setStopping(false);
        socketRef.current = null;
      };
    } catch (err) {
      setError(err.message);
      setStatus("Unable to start recording");
      setRecording(false);
      setStopping(false);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    }
  };

  const stopRecording = async () => {
    if (stopping) return;

    setStopping(true);
    setStatus("Waiting for final transcription...");

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    const socket = socketRef.current;

    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "stop" }));
    } else {
      setStopping(false);
      setRecording(false);
      setStatus("Recording stopped");
    }

    if (audioContextRef.current) {
      await audioContextRef.current.close();
      audioContextRef.current = null;
    }
  };

  const saveTranscription = async () => {
    const finalText = [
      transcript.trim(),
      interimTranscriptRef.current.trim(),
      interimTranscript.trim(),
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    if (!finalText) {
      setError("No transcription text to save.");
      return;
    }

    try {
      setError("");

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: finalText,
          translation: translatedTranscript.trim(),
          language: "Auto-detected",
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to save transcription");
      }

      setStatus("Transcription saved successfully!");

      setTranscript("");
      setInterimTranscript("");
      setTranslatedTranscript("");
      interimTranscriptRef.current = "";

      await fetchTranscriptions();
    } catch (err) {
      setError(err.message);
    }
  };

  const editTranscription = (item) => {
    setEditingId(item.id);
    setEditedText(item.text);
    setError("");
  };

  const updateTranscription = async (id) => {
    if (!editedText.trim()) {
      setError("Transcription text cannot be empty.");
      return;
    }

    try {
      setError("");

      const response = await fetch(`${API_URL}${id}/`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: editedText.trim(),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to update transcription");
      }

      setEditingId(null);
      setEditedText("");
      setStatus("Transcription updated successfully!");

      await fetchTranscriptions();
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteTranscription = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this transcription?"
    );

    if (!confirmed) return;

    try {
      setError("");

      const response = await fetch(`${API_URL}${id}/`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete transcription");
      }

      setStatus("Transcription deleted successfully!");

      await fetchTranscriptions();
    } catch (err) {
      setError(err.message);
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditedText("");
    setError("");
  };

  // Dashboard statistics
  const totalWords = transcriptions.reduce((total, item) => {
    const words = (item.text || "").trim().split(/\s+/).filter(Boolean);
    return total + words.length;
  }, 0);

  const totalCharacters = transcriptions.reduce(
    (total, item) => total + (item.text || "").length,
    0
  );

  const totalTranslations = transcriptions.filter(
    (item) => item.translation && item.translation.trim()
  ).length;

  const latestTranscription =
    transcriptions[0]?.text || "No transcripts yet";

  const filteredTranscriptions = transcriptions.filter((item) => {
    const search = searchQuery.toLowerCase();

    return (
      (item.text || "").toLowerCase().includes(search) ||
      (item.translation || "").toLowerCase().includes(search)
    );
  });

  const navigationItems = [
    { name: "Overview", icon: "▦" },
    { name: "Transcriptions", icon: "▤" },
  ];

  return (
    <div className="app">
      <header className="header">
        <h1>VoxFlow</h1>
        <p>Real-Time Speech to Text</p>
      </header>

      {/* Main Navigation */}
      <nav className="voxflow-navigation">
        {navigationItems.map((item) => (
          <button
            key={item.name}
            className={`nav-button ${
              activePage === item.name ? "active" : ""
            }`}
            onClick={() => {
              setActivePage(item.name);
              setError("");
            }}
          >
            <span>{item.icon}</span>
            {item.name}
          </button>
        ))}
      </nav>

      {/* OVERVIEW PAGE */}
      {activePage === "Overview" && (
        <>
          <section className="dashboard-summary">
            <div className="dashboard-heading">
              <div>
                <span className="eyebrow">OVERVIEW</span>
                <h2>Your transcription workspace</h2>
                <p>
                  Track your activity and manage your speech transcription
                  workflow.
                </p>
              </div>

              <div className="workspace-badge">
                <span className="status-dot" />
                Workspace active
              </div>
            </div>

            <div className="stats-grid">
              <article className="stat-card">
                <div className="stat-icon stat-icon-purple">▤</div>
                <div className="stat-label">Total transcriptions</div>
                <div className="stat-value">{transcriptions.length}</div>
                <div className="stat-footnote">
                  Saved in your workspace
                </div>
              </article>

              <article className="stat-card">
                <div className="stat-icon stat-icon-blue">Aa</div>
                <div className="stat-label">Words transcribed</div>
                <div className="stat-value">
                  {totalWords.toLocaleString()}
                </div>
                <div className="stat-footnote">
                  Across saved transcripts
                </div>
              </article>

              <article className="stat-card">
                <div className="stat-icon stat-icon-green">文</div>
                <div className="stat-label">English translations</div>
                <div className="stat-value">{totalTranslations}</div>
                <div className="stat-footnote">
                  Saved with translations
                </div>
              </article>

              <article className="stat-card stat-card-recent">
                <div className="stat-icon stat-icon-green">↻</div>
                <div className="stat-label">Latest activity</div>
                <div
                  className="stat-recent-text"
                  title={latestTranscription}
                >
                  {latestTranscription}
                </div>
                <div className="stat-footnote">
                  {transcriptions.length
                    ? "Most recent saved transcript"
                    : "Save a transcript to see activity"}
                </div>
              </article>
            </div>
          </section>

          <main className="main">
            <section className="transcription-section">
              <h2>Speech Transcription</h2>
              <p>Convert your speech into text in real time.</p>

              <div className="recording-box">
                <div className="mic-icon">🎙️</div>
                <p>{status}</p>

                {!recording ? (
                  <button
                    className="start-button"
                    onClick={startRecording}
                  >
                    Start Recording
                  </button>
                ) : (
                  <button
                    className="start-button"
                    onClick={stopRecording}
                    disabled={stopping}
                  >
                    {stopping ? "Stopping..." : "Stop Recording"}
                  </button>
                )}
              </div>

              <div className="transcript-box">
                <h3>Live Transcript</h3>

                <p>
                  {transcript}
                  <span style={{ color: "#94a3b8" }}>
                    {interimTranscript}
                  </span>
                </p>

                {translatedTranscript && (
                  <div className="transcript-section">
                    <h3>English Translation</h3>
                    <p>{translatedTranscript}</p>
                  </div>
                )}

                {transcript.trim() && !recording && (
                  <button
                    className="start-button"
                    onClick={saveTranscription}
                  >
                    Save Transcription
                  </button>
                )}
              </div>

              {error && <p className="error-message">{error}</p>}
            </section>

            {/* Recent Activity - only 3 records */}
            <section className="history-section">
              <div className="page-section-heading">
                <h2>Recent Activity</h2>
                <button
                  className="start-button"
                  onClick={() => setActivePage("Transcriptions")}
                >
                  View All
                </button>
              </div>

              {transcriptions.length === 0 ? (
                <p className="empty-message">
                  No recent activity available.
                </p>
              ) : (
                transcriptions.slice(0, 3).map((item) => (
                  <div key={item.id} className="history-item">
                    <p>{item.text}</p>

                    {item.translation && (
                      <div className="history-translation">
                        <strong>English Translation:</strong>
                        <p>{item.translation}</p>
                      </div>
                    )}

                    <small>
                      Language: {item.language || "Not specified"}
                    </small>
                  </div>
                ))
              )}
            </section>
          </main>
        </>
      )}

      {/* TRANSCRIPTIONS PAGE */}
      {activePage === "Transcriptions" && (
        <main className="main">
          <section className="history-section">
            <div className="dashboard-heading">
              <div>
                <span className="eyebrow">LIBRARY</span>
                <h2>Transcription History</h2>
                <p>
                  Search, edit, and manage all your saved transcriptions.
                </p>
              </div>

              <div className="workspace-badge">
                {transcriptions.length} saved
              </div>
            </div>

            <input
              type="text"
              className="transcription-search"
              placeholder="Search original text or English translation..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />

            {filteredTranscriptions.length === 0 ? (
              <p className="empty-message">
                {searchQuery
                  ? "No matching transcriptions found."
                  : "No transcriptions available yet."}
              </p>
            ) : (
              filteredTranscriptions.map((item) => (
                <div key={item.id} className="history-item">
                  {editingId === item.id ? (
                    <>
                      <textarea
                        value={editedText}
                        onChange={(e) => setEditedText(e.target.value)}
                        rows={4}
                      />

                      <div className="history-actions">
                        <button
                          className="start-button"
                          onClick={() => updateTranscription(item.id)}
                        >
                          Update
                        </button>

                        <button
                          className="start-button"
                          onClick={cancelEdit}
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p>{item.text}</p>

                      {item.translation && (
                        <div className="history-translation">
                          <strong>English Translation:</strong>
                          <p>{item.translation}</p>
                        </div>
                      )}

                      <small>
                        Language: {item.language || "Not specified"}
                      </small>

                      <div className="history-actions">
                        <button
                          className="start-button"
                          onClick={() => editTranscription(item)}
                        >
                          Edit
                        </button>

                        <button
                          className="start-button"
                          onClick={() => deleteTranscription(item.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </section>

          {error && <p className="error-message">{error}</p>}
        </main>
      )}

      {error && activePage !== "Overview" && (
        <p className="error-message">{error}</p>
      )}
    </div>
  );
}

export default App;
