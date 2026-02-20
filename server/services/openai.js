import OpenAI from 'openai';

class OpenAIService {
  constructor() {
    this.client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async chatCompletion(messages, model = 'gpt-4') {
    try {
      const completion = await this.client.chat.completions.create({
        model,
        messages,
        temperature: 0.7,
      });
      
      return completion.choices[0].message.content;
    } catch (error) {
      console.error('OpenAI API Error:', error);
      throw new Error('Failed to get response from OpenAI');
    }
  }

  async streamChatCompletion(messages, model = 'gpt-4', onChunk) {
    try {
      const stream = await this.client.chat.completions.create({
        model,
        messages,
        stream: true,
        temperature: 0.7,
      });

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content && onChunk) {
          onChunk(content);
        }
      }
    } catch (error) {
      console.error('OpenAI Stream Error:', error);
      throw new Error('Failed to stream from OpenAI');
    }
  }
}

export default new OpenAIService();
