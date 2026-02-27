import express from "express";
import multer from 'multer';
import { createServer as createViteServer } from "vite";
import path from "path";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json()); // Enable JSON body parsing

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", message: "AI Career Coach API is running!" });
  });

  // Multer configuration for file uploads
  const upload = multer({
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB file size limit
    fileFilter: (req, file, cb) => {
      if (file.mimetype === 'application/pdf') {
        cb(null, true);
      } else {
        cb(null, false); // Pass null for error when rejecting file
      }
    },
  });

  // API endpoint for resume upload
  app.post('/api/upload-resume', upload.single('resume'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded.' });
    }
    console.log('Received file:', req.file.originalname);
    // Here you would typically save the file or pass it to the AI for analysis
    // For now, returning a placeholder score
    const placeholderScore = Math.floor(Math.random() * 40) + 60; // Score between 60 and 99
    res.json({ message: 'Resume uploaded successfully!', fileName: req.file.originalname, score: placeholderScore });
  });

  // API endpoint for generating improved resume
  app.post('/api/generate-improved-resume', (req, res) => {
    // In a real application, you would send the resume content to an AI model
    // and get an improved version. For now, we'll return a placeholder.
    const improvedResume = `
      [Improved Resume Content Example]\n\n      **Summary:** Highly motivated and results-oriented professional with X years of experience in [industry]. Proven ability to [key skill 1] and [key skill 2]. Seeking to leverage expertise in [area] to contribute to [company/role].\n\n      **Experience:**\n      *   **[Previous Role]** at [Company Name] (Dates)\n          *   [Action Verb] [Quantifiable Result] by [Method].\n          *   [Action Verb] [Quantifiable Result] by [Method].\n\n      **Skills:** [Updated Skill List]\n\n      **Education:** [Your Education]\n    `;
    res.json({ improvedResume });
  });

  // API endpoint for job recommendations
  app.get('/api/job-recommendations', (req, res) => {
    // In a real application, you would use AI to analyze the resume and recommend jobs.
    // For now, we'll return a placeholder list.
    const jobs = [
      'Software Engineer',
      'Data Scientist',
      'Product Manager',
      'UX Designer',
      'DevOps Engineer',
    ];
    res.json({ jobs });
  });

  // API endpoint for interview start
  app.post('/api/interview/start', (req, res) => {
    // In a real application, this would initiate a conversation with an AI model
    // and return the first question.
    res.json({ question: 'Tell me about yourself.' });
  });

  // API endpoint for interview response
  app.post('/api/interview/respond', upload.single('audio'), (req, res) => {
    const { question, response: userAnswer } = req.body;
    const audioFile = req.file;

    console.log('Received text response:', userAnswer, 'for question:', question);
    if (audioFile) {
      console.log('Received audio file:', audioFile.originalname, audioFile.mimetype);
      // In a real application, you would send this audio to a speech-to-text service
      // and then analyze the transcription for clarity, pace, and confidence.
    }

    // Placeholder speech analysis feedback
    const clarityScore = Math.floor(Math.random() * 5) + 5; // 5-9
    const paceScore = Math.floor(Math.random() * 5) + 5; // 5-9
    const confidenceScore = Math.floor(Math.random() * 5) + 5; // 5-9

    const speechFeedback = `\n\n**Speech Analysis:**\n- Clarity: ${clarityScore}/10\n- Pace: ${paceScore}/10\n- Confidence: ${confidenceScore}/10\n`;

    // In a real application, this would send the user's response (text and/or audio) to the AI,
    // get combined feedback, and potentially the next question.
    const textFeedback = `Thank you for your response. You mentioned [key point from response]. Consider elaborating on [related topic].`;
    const combinedFeedback = textFeedback + speechFeedback;

    const nextQuestion = 'Can you describe a challenging situation you faced at work and how you overcame it?';
    res.json({ feedback: combinedFeedback, nextQuestion });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
      root: process.cwd(),
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    app.use(express.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
