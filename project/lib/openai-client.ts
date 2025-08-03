export class OpenAIClient {
  private apiKey: string;
  private baseURL = 'https://api.openai.com/v1';

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async chatCompletion(message: string): Promise<{ text: string; latency: number }> {
    const startTime = performance.now();
    
    try {
      const response = await fetch(`${this.baseURL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages: [
            {
              role: 'system',
              content: 'You are a helpful voice assistant. Keep responses concise and conversational, as they will be converted to speech.'
            },
            {
              role: 'user',
              content: message
            }
          ],
          max_tokens: 150,
          temperature: 0.7,
        }),
      });

      if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const endTime = performance.now();
      const latency = endTime - startTime;

      return {
        text: data.choices[0]?.message?.content || 'I apologize, but I couldn\'t generate a response.',
        latency
      };
    } catch (error) {
      const endTime = performance.now();
      const latency = endTime - startTime;
      
      console.error('OpenAI API error:', error);
      return {
        text: 'I\'m sorry, I\'m having trouble connecting to my language model right now.',
        latency
      };
    }
  }
}