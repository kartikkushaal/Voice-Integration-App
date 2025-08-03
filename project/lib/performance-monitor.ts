export interface PerformanceMetrics {
  sttLatency: number;
  apiLatency: number;
  ttsLatency: number;
  totalLatency: number;
  startTime: number;
  endTime: number;
}

export class PerformanceMonitor {
  private metrics: PerformanceMetrics[] = [];
  private currentSession: Partial<PerformanceMetrics> = {};

  startSession(): void {
    this.currentSession = {
      startTime: performance.now()
    };
  }

  recordSTTLatency(latency: number): void {
    this.currentSession.sttLatency = latency;
  }

  recordAPILatency(latency: number): void {
    this.currentSession.apiLatency = latency;
  }

  recordTTSLatency(latency: number): void {
    this.currentSession.ttsLatency = latency;
  }

  endSession(): PerformanceMetrics | null {
    if (!this.currentSession.startTime) {
      return null;
    }

    const endTime = performance.now();
    const totalLatency = endTime - this.currentSession.startTime;

    const metrics: PerformanceMetrics = {
      sttLatency: this.currentSession.sttLatency || 0,
      apiLatency: this.currentSession.apiLatency || 0,
      ttsLatency: this.currentSession.ttsLatency || 0,
      totalLatency,
      startTime: this.currentSession.startTime,
      endTime
    };

    this.metrics.push(metrics);
    this.currentSession = {};

    return metrics;
  }

  getAverageMetrics(): Partial<PerformanceMetrics> {
    if (this.metrics.length === 0) {
      return {};
    }

    const totals = this.metrics.reduce(
      (acc, metric) => ({
        sttLatency: acc.sttLatency + metric.sttLatency,
        apiLatency: acc.apiLatency + metric.apiLatency,
        ttsLatency: acc.ttsLatency + metric.ttsLatency,
        totalLatency: acc.totalLatency + metric.totalLatency,
      }),
      { sttLatency: 0, apiLatency: 0, ttsLatency: 0, totalLatency: 0 }
    );

    const count = this.metrics.length;
    return {
      sttLatency: totals.sttLatency / count,
      apiLatency: totals.apiLatency / count,
      ttsLatency: totals.ttsLatency / count,
      totalLatency: totals.totalLatency / count,
    };
  }

  getRecentMetrics(count: number = 5): PerformanceMetrics[] {
    return this.metrics.slice(-count);
  }

  isWithinTarget(targetMs: number = 1200): boolean {
    const recent = this.getRecentMetrics(3);
    if (recent.length === 0) return false;
    
    const avgTotal = recent.reduce((sum, m) => sum + m.totalLatency, 0) / recent.length;
    return avgTotal <= targetMs;
  }
}