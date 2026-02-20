import express from 'express';
import openaiService from '../services/openai.js';

const router = express.Router();

// Chat completion endpoint
router.post('/chat', async (req, res) => {
  try {
    const { messages, model = 'gpt-4' } = req.body;
    
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required' });
    }

    const response = await openaiService.chatCompletion(messages, model);
    
    res.json({ response });
  } catch (error) {
    console.error('Chat endpoint error:', error);
    res.status(500).json({ error: 'Failed to process chat request' });
  }
});

// Streaming chat endpoint
router.post('/chat/stream', async (req, res) => {
  try {
    const { messages, model = 'gpt-4' } = req.body;
    
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required' });
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });

    await openaiService.streamChatCompletion(messages, model, (chunk) => {
      res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
    });

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (error) {
    console.error('Stream chat endpoint error:', error);
    res.write(`data: ${JSON.stringify({ error: 'Failed to stream chat' })}\n\n`);
    res.end();
  }
});

export default router;
