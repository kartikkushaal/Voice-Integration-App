# Voice AI Assistant

A Next.js application that provides offline-first voice interaction using local speech-to-text (Whisper WASM), OpenAI Chat Completion, and local text-to-speech synthesis.

## Features

- **Offline-First Architecture**: Runs offline after initial load except for OpenAI API calls
- **Local Speech-to-Text**: Uses Whisper WASM in Web Worker for real-time transcription
- **OpenAI Integration**: Chat Completion API for intelligent responses
- **Local Text-to-Speech**: Coqui-style TTS model running in Web Worker
- **Performance Monitoring**: Real-time latency tracking with <1.2s target
- **PWA Support**: Service Worker with model precaching
- **End-of-Speech Detection**: Automatic pipeline triggering

## Technical Architecture

### Core Components

1. **Service Worker (`/public/sw.js`)**
   - Precaches Whisper WASM files and TTS models on install
   - Provides offline functionality for cached resources
   - Handles network-first strategy for API calls

2. **Web Workers**
   - **Whisper Worker** (`/public/workers/whisper-worker.js`): Local STT processing
   - **TTS Worker** (`/public/workers/tts-worker.js`): Local speech synthesis

3. **Audio Pipeline**
   - Real-time audio recording with silence detection
   - Streaming audio chunks to Whisper worker
   - Immediate audio playback when TTS is ready

4. **Performance Monitoring**
   - Tracks STT, API, TTS, and total latencies
   - Displays metrics in real-time
   - Targets <1.2s total response time

### Interaction Flow

1. **Audio Capture**: User presses record button, microphone starts capturing
2. **Real-time STT**: Audio chunks stream to Whisper worker for live transcription
3. **Silence Detection**: End-of-speech triggers final transcription
4. **LLM Processing**: Final transcript sent to OpenAI Chat Completion
5. **TTS Synthesis**: Response text processed by local TTS model
6. **Audio Playback**: Generated audio plays immediately when ready

## Setup

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Add OpenAI API Key**
   - Start the application
   - Enter your OpenAI API key in the setup screen
   - Key is stored locally in localStorage

3. **Development Server**
   ```bash
   npm run dev
   ```

4. **Production Build**
   ```bash
   npm run build
   npm start
   ```

## Performance Targets

- **STT Latency**: <300ms for real-time transcription
- **API Latency**: <500ms for OpenAI response
- **TTS Latency**: <400ms for speech synthesis
- **Total Pipeline**: <1200ms end-to-end

## Browser Requirements

- Modern browser with Web Workers support
- Microphone access permission
- Audio playback capabilities
- Service Worker support for offline functionality

## Model Files (Production Implementation)

In a production environment, you would need to include:

- `whisper-base.bin`: Pre-trained Whisper model weights
- `whisper.wasm`: Whisper WASM runtime
- `tts-model.bin`: TTS model weights (e.g., Coqui TTS)
- `tts-config.json`: TTS model configuration

These files should be placed in `/public/models/` and will be automatically cached by the Service Worker.

## Development Notes

This implementation includes simulated WASM workers for demonstration purposes. In production:

1. Replace simulated Whisper worker with actual whisper.cpp WASM integration
2. Replace simulated TTS worker with real Coqui TTS or similar model
3. Add proper error handling for model loading failures
4. Implement progressive model downloading for better UX
5. Add model switching capabilities for different languages/voices

## Performance Monitoring

The app includes comprehensive performance tracking:

- Real-time latency display
- Average performance metrics
- Target achievement indicators
- Historical performance data

## Offline Capabilities

After initial load and model caching:
- Full STT processing works offline
- TTS synthesis works offline
- Only OpenAI API calls require internet connection
- Graceful degradation when offline

## License

MIT License - See LICENSE file for details