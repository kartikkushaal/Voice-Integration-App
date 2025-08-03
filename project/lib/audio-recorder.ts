export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;
  
  private isRecording = false;
  private silenceThreshold = -50; // dB
  private silenceTimeout = 2000; // ms
  private silenceTimer: NodeJS.Timeout | null = null;
  
  private onAudioChunk?: (audioData: Float32Array) => void;
  private onSilenceDetected?: () => void;
  private onVolumeChange?: (volume: number) => void;

  constructor(options: {
    onAudioChunk?: (audioData: Float32Array) => void;
    onSilenceDetected?: () => void;
    onVolumeChange?: (volume: number) => void;
  }) {
    this.onAudioChunk = options.onAudioChunk;
    this.onSilenceDetected = options.onSilenceDetected;
    this.onVolumeChange = options.onVolumeChange;
  }

  async initialize(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      this.audioContext = new AudioContext({ sampleRate: 16000 });
      this.source = this.audioContext.createMediaStreamSource(this.stream);
      this.analyser = this.audioContext.createAnalyser();
      
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.8;
      
      this.source.connect(this.analyser);
      
      // Create a script processor for real-time audio processing
      const processor = this.audioContext.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (event) => {
        if (this.isRecording) {
          const inputBuffer = event.inputBuffer;
          const inputData = inputBuffer.getChannelData(0);
          
          // Convert to the format expected by Whisper
          const audioData = new Float32Array(inputData);
          this.onAudioChunk?.(audioData);
          
          // Check for silence
          this.checkSilence();
        }
      };
      
      this.source.connect(processor);
      processor.connect(this.audioContext.destination);
      
    } catch (error) {
      throw new Error(`Failed to initialize audio recorder: ${error}`);
    }
  }

  startRecording(): void {
    if (!this.audioContext || !this.stream) {
      throw new Error('Audio recorder not initialized');
    }
    
    this.isRecording = true;
    this.resetSilenceTimer();
  }

  stopRecording(): void {
    this.isRecording = false;
    this.clearSilenceTimer();
  }

  private checkSilence(): void {
    if (!this.analyser) return;
    
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteFrequencyData(dataArray);
    
    // Calculate average volume
    const average = dataArray.reduce((sum, value) => sum + value, 0) / bufferLength;
    const volume = 20 * Math.log10(average / 255); // Convert to dB
    
    this.onVolumeChange?.(Math.max(-100, volume));
    
    if (volume < this.silenceThreshold) {
      if (!this.silenceTimer) {
        this.silenceTimer = setTimeout(() => {
          if (this.isRecording) {
            this.onSilenceDetected?.();
          }
        }, this.silenceTimeout);
      }
    } else {
      this.resetSilenceTimer();
    }
  }

  private resetSilenceTimer(): void {
    this.clearSilenceTimer();
  }

  private clearSilenceTimer(): void {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  getVolume(): number {
    if (!this.analyser) return -100;
    
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteFrequencyData(dataArray);
    
    const average = dataArray.reduce((sum, value) => sum + value, 0) / bufferLength;
    return 20 * Math.log10(average / 255);
  }

  cleanup(): void {
    this.stopRecording();
    
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
    }
    
    if (this.audioContext) {
      this.audioContext.close();
    }
  }
}