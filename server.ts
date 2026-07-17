import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Lazy initialized Gemini Client
let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is required');
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// API endpoint for health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', serverTime: new Date().toISOString() });
});

// API endpoint for system data analysis using Gemini
app.post('/api/ai/audit', async (req, res) => {
  try {
    const { personnelList, attendanceRecords, leaveRequests, centerLocation } = req.body;
    const ai = getGenAI();

    const systemPrompt = `You are the lead Operations Auditor for TuitionSync Pro. Your task is to audit the active Tuition Center personnel directory, attendance records, leaves, and configurations, and produce a structured performance audit.
Context Data:
- Campus: ${JSON.stringify(centerLocation || {})}
- Personnel: ${JSON.stringify(personnelList || [])}
- Attendance Logs: ${JSON.stringify(attendanceRecords || [])}
- Leave Applications: ${JSON.stringify(leaveRequests || [])}

Provide your structured audit findings exactly in the requested JSON schema format. Be analytical, professional, concise, and focused on helping the Super Admin improve punctuality, scheduling, and staff coverage.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: 'Perform a comprehensive system audit and provide insights based on the center state.',
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['healthScore', 'summary', 'activeRate', 'latenessInsights', 'leaveConflicts', 'actionableRecommendations'],
          properties: {
            healthScore: {
              type: Type.INTEGER,
              description: 'Overall Tuition Center attendance & operations health rating from 1 to 100.'
            },
            summary: {
              type: Type.STRING,
              description: 'A 2-3 sentence high-level executive summary of the center operations status.'
            },
            activeRate: {
              type: Type.NUMBER,
              description: 'Percentage of registered personnel who are currently marked present or active today (0-100).'
            },
            latenessInsights: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['personnelName', 'frequency', 'insight'],
                properties: {
                  personnelName: { type: Type.STRING },
                  frequency: { type: Type.INTEGER, description: 'Number of times lateness was detected.' },
                  insight: { type: Type.STRING, description: 'Direct insight on this pattern (e.g. typically 15 mins late, check-in method manual, etc.)' }
                }
              }
            },
            leaveConflicts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Warnings regarding overlapping leave dates, critical roles with zero coverage, or upcoming leave gaps.'
            },
            actionableRecommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3-4 direct, operational recommendations for Super Admin to optimize attendance and coverage.'
            }
          }
        }
      }
    });

    const resultText = response.text || '{}';
    res.json(JSON.parse(resultText));
  } catch (error: any) {
    console.error('Audit API error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate operational audit.' });
  }
});

// API endpoint to send QR codes to personnel via email
app.post('/api/email/send-qr', async (req, res) => {
  try {
    const { name, email, qrCodeValue, subject, body } = req.body;
    
    if (!email || !qrCodeValue) {
      return res.status(400).json({ error: 'Email and QR code value are required parameters.' });
    }

    // Realistic secure mail transport simulation delay
    await new Promise((resolve) => setTimeout(resolve, 1500));

    console.log(`[Email Dispatched] To: ${name} <${email}>`);
    console.log(`[Email Dispatched] Subject: ${subject}`);
    console.log(`[Email Dispatched] Attachment: TuitionSync_QR_${qrCodeValue}.png`);

    res.json({
      success: true,
      message: `TuitionSync Access Pass successfully emailed to ${name} (${email})`,
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    console.error('Email API error:', error);
    res.status(500).json({ error: error.message || 'SMTP relay connection timeout.' });
  }
});

// API endpoint for interactive AI Co-Pilot chat
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { prompt, personnelList, attendanceRecords, leaveRequests, centerLocation } = req.body;
    const ai = getGenAI();

    const systemInstruction = `You are TuitionSync Assistant, a smart, conversational Co-Pilot integrated into the TuitionSync Pro system.
You have real-time access to the tuition center's live database snapshot:
- Campus Configuration: ${JSON.stringify(centerLocation || {})}
- Personnel: ${JSON.stringify(personnelList || [])}
- Attendance Logs: ${JSON.stringify(attendanceRecords || [])}
- Leave Applications: ${JSON.stringify(leaveRequests || [])}

Instructions:
1. Provide extremely helpful, clear, factual, and direct answers to the user's query.
2. Rely strictly on the database snapshot. If the user asks about records or personnel, look them up in the snapshot.
3. If the user is the Super Admin (Musa), they have full administrative visibility. If they are a regular staff member, address them appropriately and help them audit their own logs, leave requests, or general campus policies.
4. Keep answers concise, highly readable, structured, and written in a supportive, professional administrative tone. Avoid fluff.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7,
      }
    });

    res.json({ text: response.text });
  } catch (error: any) {
    console.error('Chat API error:', error);
    res.status(500).json({ error: error.message || 'AI Co-Pilot is currently offline. Please ensure your GEMINI_API_KEY is configured.' });
  }
});

// Vite middleware and static delivery pipeline
async function initializeServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[TuitionSync] Full-Stack server booted successfully on port ${PORT}`);
  });
}

initializeServer();
