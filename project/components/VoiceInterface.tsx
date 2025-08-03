'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Mic, MicOff, Volume2, Loader2, Settings } from 'lucide-react';
import { AudioRecorder } from '@/lib/audio-recorder';
import { OpenAIClient } from '@/lib/openai-client';
import { PerformanceMonitor, PerformanceMetrics } from '@/lib/performance-monitor';

interface VoiceInterfaceProps {
  apiKey: string;
}

type AppState = 'idle' | 'recording' | 'processing' | 'speaking' | 'error';

export function VoiceInterface({ apiKey }: VoiceInterfaceProps) {
  const [state, setState] = useState<AppState>('idle');
  const [transcript, setTranscript] = useState('');
  const [response, setResponse] = useState('');
  const [volume, setVolume] = useState(-100);
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audioRecorderRef = useRef<AudioRecorder | null>(null);
  const openaiClientRef = useRef<OpenAIClient | null>(null);
  const whisperWorkerRef = useRef<Worker | null>(null);
  const ttsWorkerRef = useRef<Worker | null>(null);
  const performanceMonitorRef = useRef(new PerformanceMonitor());
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    initializeServices();
    return () => cleanup();
  }, [apiKey]);

  const initializeServices = async () => {
    try {
      setState('processing');
      setError(null);

      // Initialize OpenAI client
      openaiClientRef.current = new OpenAIClient(apiKey);

      // Initialize Web Workers
      whisperWorkerRef.current = new Worker('/workers/whisper-worker.js');
      ttsWorkerRef.current = new Worker('/workers/tts-worker.js');

      // Set up worker message handlers
      whisperWorkerRef.current.onmessage = handleWhisperWorkerMessage;
      ttsWorkerRef.current.onmessage = handleTTSWorkerMessage;

      // Initialize workers
      await Promise.all([
        new Promise<void>((resolve) => {
          const handler = (event: MessageEvent) => {
            if (event.data.type === 'initialized') {
              whisperWorkerRef.current?.removeEventListener('message', handler);
              resolve();
            }
          };
          whisperWorkerRef.current?.addEventListener('message', handler);
          whisperWorkerRef.current?.postMessage({ type: 'initialize' });
        }),
        new Promise<void>((resolve) => {
          const handler = (event: MessageEvent) => {
            if (event.data.type === 'initialized') {
              ttsWorkerRef.current?.removeEventListener('message', handler);
              resolve();
            }
          };
          ttsWorkerRef.current?.addEventListener('message', handler);
          ttsWorkerRef.current?.postMessage({ type: 'initialize' });
        })
      ]);

      // Initialize audio recorder
      audioRecorderRef.current = new AudioRecorder({
        onAudioChunk: (audioData) => {
          whisperWorkerRef.current?.postMessage({
            type: 'audio-chunk',
            data: Array.from(audioData)
          });
        },
        onSilenceDetected: () => {
          handleSilenceDetected();
        },
        onVolumeChange: (vol) => {
          setVolume(vol);
        }
      });

      await audioRecorderRef.current.initialize();
      audioContextRef.current = new AudioContext({ sampleRate: 22050 });

      setIsInitialized(true);
      setState('idle');
    } catch (error) {
      console.error('Failed to initialize services:', error);
      setError(error instanceof Error ? error.message : 'Initialization failed');
      setState('error');
    }
  };

  const handleWhisperWorkerMessage = (event: MessageEvent) => {
    const { type, text, latency, isFinal } = event.data;
    
    if (type === 'transcript') {
      setTranscript(text);
      
      if (isFinal) {
        performanceMonitorRef.current.recordSTTLatency(latency);
        processWithLLM(text);
      }
    }
  };

  const handleTTSWorkerMessage = async (event: MessageEvent) => {
    const { type, audioBuffer, latency } = event.data;
    
    if (type === 'audio-ready') {
      performanceMonitorRef.current.recordTTSLatency(latency);
      await playAudio(audioBuffer);
      
      const finalMetrics = performanceMonitorRef.current.endSession();
      setMetrics(finalMetrics);
      setState('idle');
    }
  };

  const startRecording = () => {
    if (!audioRecorderRef.current || !isInitialized) return;
    
    performanceMonitorRef.current.startSession();
    setState('recording');
    setTranscript('');
    setResponse('');
    setError(null);
    audioRecorderRef.current.startRecording();
  };

  const stopRecording = () => {
    if (!audioRecorderRef.current) return;
    
    audioRecorderRef.current.stopRecording();
    whisperWorkerRef.current?.postMessage({ type: 'finalize' });
    setState('processing');
  };

  const handleSilenceDetected = () => {
    if (state === 'recording') {
      stopRecording();
    }
  };

  const processWithLLM = async (text: string) => {
    if (!openaiClientRef.current) return;
    
    try {
      const result = await openaiClientRef.current.chatCompletion(text);
      performanceMonitorRef.current.recordAPILatency(result.latency);
      
      setResponse(result.text);
      
      // Send to TTS
      ttsWorkerRef.current?.postMessage({
        type: 'synthesize',
        data: { text: result.text }
      });
      
      setState('speaking');
    } catch (error) {
      console.error('LLM processing error:', error);
      setError('Failed to process with language model');
      setState('error');
    }
  };

  const playAudio = async (audioData: Float32Array) => {
    if (!audioContextRef.current) return;
    
    try {
      const audioBuffer = audioContextRef.current.createBuffer(
        1,
        audioData.length,
        audioContextRef.current.sampleRate
      );
      
      audioBuffer.copyToChannel(audioData, 0);
      
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);
      source.start();
      
      source.onended = () => {
        setState('idle');
      };
    } catch (error) {
      console.error('Audio playback error:', error);
      setState('idle');
    }
  };

  const cleanup = () => {
    audioRecorderRef.current?.cleanup();
    whisperWorkerRef.current?.terminate();
    ttsWorkerRef.current?.terminate();
    audioContextRef.current?.close();
  };

  const getStateColor = (state: AppState) => {
    switch (state) {
      case 'recording': return 'bg-red-500';
      case 'processing': return 'bg-yellow-500';
      case 'speaking': return 'bg-green-500';
      case 'error': return 'bg-red-600';
      default: return 'bg-gray-500';
    }
  };

  const getVolumeWidth = () => {
    const normalized = Math.max(0, (volume + 100) / 100);
    return `${normalized * 100}%`;
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Volume2 className="h-6 w-6" />
            Voice AI Assistant
            <Badge variant={isInitialized ? 'default' : 'secondary'}>
              {isInitialized ? 'Ready' : 'Initializing...'}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Status Indicator */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${getStateColor(state)}`} />
              <span className="font-medium capitalize">{state}</span>
            </div>
            
            {state === 'recording' && (
              <div className="flex-1 max-w-xs">
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    className="bg-blue-600 h-2 rounded-full transition-all duration-100"
                    style={{ width: getVolumeWidth() }}
                  />
                </div>
                <span className="text-xs text-gray-500">Volume: {volume.toFixed(1)} dB</span>
              </div>
            )}
          </div>

          {/* Main Control Button */}
          <div className="flex justify-center">
            <Button
              size="lg"
              variant={state === 'recording' ? 'destructive' : 'default'}
              onClick={state === 'recording' ? stopRecording : startRecording}
              disabled={!isInitialized || state === 'processing' || state === 'speaking'}
              className="w-32 h-32 rounded-full"
            >
              {state === 'processing' || state === 'speaking' ? (
                <Loader2 className="h-12 w-12 animate-spin" />
              ) : state === 'recording' ? (
                <MicOff className="h-12 w-12" />
              ) : (
                <Mic className="h-12 w-12" />
              )}
            </Button>
          </div>

          {/* Transcript Display */}
          {transcript && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Transcript</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700">{transcript}</p>
              </CardContent>
            </Card>
          )}

          {/* Response Display */}
          {response && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Assistant Response</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700">{response}</p>
              </CardContent>
            </Card>
          )}

          {/* Error Display */}
          {error && (
            <Card className="border-red-200 bg-red-50">
              <CardContent className="pt-6">
                <p className="text-red-800">{error}</p>
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>

      {/* Performance Metrics */}
      {metrics && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Performance Metrics
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {metrics.sttLatency.toFixed(0)}ms
                </div>
                <div className="text-sm text-gray-500">STT Latency</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {metrics.apiLatency.toFixed(0)}ms
                </div>
                <div className="text-sm text-gray-500">API Latency</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">
                  {metrics.ttsLatency.toFixed(0)}ms
                </div>
                <div className="text-sm text-gray-500">TTS Latency</div>
              </div>
              <div className="text-center">
                <div className={`text-2xl font-bold ${metrics.totalLatency <= 1200 ? 'text-green-600' : 'text-red-600'}`}>
                  {metrics.totalLatency.toFixed(0)}ms
                </div>
                <div className="text-sm text-gray-500">Total Latency</div>
                <div className="text-xs text-gray-400">Target: &lt;1200ms</div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}