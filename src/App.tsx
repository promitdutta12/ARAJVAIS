/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import FileUpload from './components/FileUpload';

export default function App() {
  const [isLoading, setIsLoading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [resumeScore, setResumeScore] = useState<number | null>(null);
  const [isGeneratingImprovedResume, setIsGeneratingImprovedResume] = useState(false);
  const [improvedResumeText, setImprovedResumeText] = useState<string | null>(null);
  const [recommendedJobs, setRecommendedJobs] = useState<string[]>([]);

  // Interview Simulator states
  const [isInterviewActive, setIsInterviewActive] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState<string | null>(null);

  const [aiFeedback, setAiFeedback] = useState<string | null>(null);
  const [isInterviewLoading, setIsInterviewLoading] = useState(false);
  const [showTips, setShowTips] = useState(false);

  const toggleTipsVisibility = () => {
    setShowTips(!showTips);
  };
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [audioChunks, setAudioChunks] = useState<Blob[]>([]);

  // Live API states
  const [liveSession, setLiveSession] = useState<any | null>(null);
  const [isLiveStreaming, setIsLiveStreaming] = useState(false);
  const [transcript, setTranscript] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const handleFileUpload = async (file: File) => {
    setIsLoading(true);
    setUploadSuccess(null);
    setUploadError(null);
    console.log('File uploaded:', file.name);
    const formData = new FormData();
    formData.append('resume', file);

    try {
      const response = await fetch('/api/upload-resume', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        setUploadSuccess(data.message || 'Resume uploaded successfully!');
        setResumeScore(data.score || null);
        // Fetch job recommendations after successful upload
        fetchJobRecommendations();
      } else {
        const errorData = await response.json();
        setUploadError(errorData.message || 'Resume upload failed.');
      }
    } catch (error) {
      console.error('Error uploading resume:', error);
      setUploadError('An unexpected error occurred during upload.');
    } finally {
      setIsLoading(false);
    }
  };

  const [isFetchingJobs, setIsFetchingJobs] = useState(false);

  const fetchJobRecommendations = async () => {
    setIsFetchingJobs(true);
    setRecommendedJobs([]);
    try {
      const response = await fetch('/api/job-recommendations');
      if (response.ok) {
        const data = await response.json();
        setRecommendedJobs(data.jobs || []);
      } else {
        console.error('Failed to fetch job recommendations.');
      }
    } catch (error) {
      console.error('Error fetching job recommendations:', error);
    } finally {
      setIsFetchingJobs(false);
    }
  };



  const handleStartInterview = async () => {
    setIsInterviewLoading(true);
    setAiFeedback(null);
    setTranscript('');
    setIsLiveStreaming(false);

    try {
      setIsInterviewLoading(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      mediaStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }

      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioContext;
      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      audioProcessorRef.current = processor;

      processor.onaudioprocess = (event) => {
        const inputBuffer = event.inputBuffer.getChannelData(0);
        const pcmData = new Int16Array(inputBuffer.length);
        for (let i = 0; i < inputBuffer.length; i++) {
          pcmData[i] = Math.max(-1, Math.min(1, inputBuffer[i])) * 0x7FFF;
        }
        const base64Data = btoa(String.fromCharCode.apply(null, Array.from(new Uint8Array(pcmData.buffer))));
        liveSession?.sendRealtimeInput({ media: { data: base64Data, mimeType: 'audio/pcm;rate=16000' } });
      };

      source.connect(processor);
      processor.connect(audioContext.destination);

      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const session = await ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            setIsLiveStreaming(true);
            console.log('Live API session opened');
          },
          onmessage: async (message) => {
            if (message.serverContent?.modelTurn?.parts) {
              const questionPart = message.serverContent.modelTurn.parts.find(part => part.text);
              if (questionPart?.text) {
                setCurrentQuestion(questionPart.text);
              }
              const audioPart = message.serverContent.modelTurn.parts.find(part => part.inlineData?.mimeType?.startsWith('audio'));
              if (audioPart?.inlineData?.data) {
                // Handle AI audio response playback if needed
              }
            }
            if (message.serverContent?.inputTranscription?.text) {
              setTranscript(message.serverContent.inputTranscription.text);
            }
            if (message.serverContent?.modelTurn?.parts) {
              const feedbackPart = message.serverContent.modelTurn.parts.find(part => part.text);
              if (feedbackPart?.text) {
                setAiFeedback(feedbackPart.text);
              }
            }
          },
          onclose: () => {
            setIsLiveStreaming(false);
            console.log('Live API session closed');
          },
          onerror: (error) => {
            console.error('Live API error:', error);
            setAiFeedback('Live API error occurred.');
            setIsLiveStreaming(false);
          },
        },
        config: {
          responseModalities: [Modality.AUDIO], // Must be [Modality.AUDIO]
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          systemInstruction: 'You are an AI interviewer. Ask one question at a time and provide constructive feedback on the user\'s response, including clarity, pace, and confidence.',
          outputAudioTranscription: {},
          inputAudioTranscription: {},
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      setLiveSession(session);
      setIsInterviewActive(true);
    } catch (error) {
      console.error('Error starting live interview:', error);
      setAiFeedback('An error occurred while starting the live interview.');
    } finally {
      setIsInterviewLoading(false);
    }
  };



  const handleEndInterview = () => {
    liveSession?.close();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioProcessorRef.current) {
      audioProcessorRef.current.disconnect();
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
    setIsInterviewActive(false);
    setLiveSession(null);
    setIsLiveStreaming(false);
    setCurrentQuestion(null);
    setAiFeedback(null);
    setTranscript('');
  };

  const handleGenerateImprovedResume = async () => {
    setIsGeneratingImprovedResume(true);
    setImprovedResumeText(null);

    try {
      const response = await fetch('/api/generate-improved-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ /* You might send some context here, e.g., the original resume text or analysis results */ }),
      });

      if (response.ok) {
        const data = await response.json();
        setImprovedResumeText(data.improvedResume || 'No improved resume text received.');
      } else {
        console.error('Failed to generate improved resume.');
        setImprovedResumeText('Failed to generate improved resume.');
      }
    } catch (error) {
      console.error('Error generating improved resume:', error);
      setImprovedResumeText('An error occurred while generating the improved resume.');
    } finally {
      setIsGeneratingImprovedResume(false);
    }
  };

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col items-start justify-between p-8 lg:p-16 bg-white text-gray-900">
        <div className="flex flex-col gap-4">
          <h1 className="text-5xl lg:text-7xl font-extrabold leading-tight tracking-tighter">
            AI Career Coach
          </h1>
          <p className="text-lg lg:text-xl text-gray-700">
            Your ultimate platform for resume analysis, job recommendations, and virtual interview simulations.
          </p>
        </div>
        <div className="mt-12 w-full">
          <h2 className="text-2xl lg:text-3xl font-bold mb-4">Resume Analyzer & Job Recommender</h2>
          <p className="text-gray-600 mb-4">
            Upload your resume and get instant feedback on skills, job roles, ATS optimization, and a comprehensive score.
          </p>
          <FileUpload onFileUpload={handleFileUpload} />
          {isLoading && (
            <div className="mt-4 flex items-center gap-2 text-blue-600">
              <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>Uploading resume...</span>
            </div>
          )}
          {uploadSuccess && (
            <div className="mt-4 text-green-600 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
              <span>{uploadSuccess}</span>
            </div>
          )}
          {resumeScore !== null && (
            <div className="mt-4 text-gray-800 flex items-center gap-2 text-lg font-semibold">
              <span>Resume Score:</span>
              <span className="text-blue-600">{resumeScore}%</span>
            </div>
          )}
          {uploadError && (
            <div className="mt-4 text-red-600 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <span>{uploadError}</span>
            </div>
          )}

          {resumeScore !== null && !isGeneratingImprovedResume && (
            <button
              onClick={handleGenerateImprovedResume}
              className="mt-6 px-6 py-3 bg-purple-600 text-white rounded-lg shadow-md hover:bg-purple-700 transition-colors"
            >
              Generate Improved Resume
            </button>
          )}

          {isGeneratingImprovedResume && (
            <div className="mt-4 flex items-center gap-2 text-purple-600">
              <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>Generating improved resume...</span>
            </div>
          )}

          {improvedResumeText && (
            <div className="mt-6 p-4 bg-gray-100 rounded-lg text-gray-800">
              <h3 className="text-lg font-semibold mb-2">Improved Resume Version:</h3>
              <p className="whitespace-pre-wrap">{improvedResumeText}</p>
            </div>
          )}

          {isFetchingJobs && (
            <div className="mt-4 flex items-center gap-2 text-blue-600">
              <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>Fetching job recommendations...</span>
            </div>
          )}

          {recommendedJobs.length > 0 && (
            <div className="mt-6 p-4 bg-gray-100 rounded-lg text-gray-800">
              <h3 className="text-lg font-semibold mb-2">Recommended Job Roles:</h3>
              <ul className="list-disc pl-5">
                {recommendedJobs.map((job, index) => (
                  <li key={index}>{job}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col items-start justify-between p-8 lg:p-16 bg-gray-900 text-white">
        <div className="flex flex-col gap-4">
          <h2 className="text-2xl lg:text-3xl font-bold mb-4">Virtual AI Interview Simulator</h2>
          <p className="text-gray-400 mb-4">
            Practice your interviewing skills with an AI that asks questions, analyzes your speech, and provides improvement tips.
          </p>
          {!isInterviewActive && (
            <button
              onClick={handleStartInterview}
              className="px-6 py-3 bg-green-600 text-white rounded-lg shadow-md hover:bg-green-700 transition-colors"
              disabled={isInterviewLoading}
            >
              {isInterviewLoading ? 'Starting Interview...' : 'Start Interview'}
            </button>
          )}

          <div className="mt-6 w-full">
            <button
              onClick={toggleTipsVisibility}
              className="w-full flex justify-between items-center px-4 py-2 bg-gray-700 text-white rounded-lg shadow-md hover:bg-gray-600 transition-colors"
            >
              <span>Interview Tips & Best Practices</span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className={`h-5 w-5 transform ${showTips ? 'rotate-180' : 'rotate-0'} transition-transform`}
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
            {showTips && (
              <div className="mt-4 p-4 bg-gray-800 rounded-lg text-gray-200">
                <h4 className="font-semibold mb-2">General Interview Tips:</h4>
                <ul className="list-disc pl-5 space-y-2">
                  <li>**Research the Company:** Understand their mission, values, and recent projects.</li>
                  <li>**Know Your Resume:** Be prepared to discuss every point on your resume in detail.</li>
                  <li>**Practice Common Questions:** Prepare answers for questions like "Tell me about yourself," "Why do you want this job?" and "What are your strengths and weaknesses?"</li>
                  <li>**STAR Method:** Use the Situation, Task, Action, Result method for behavioral questions.</li>
                  <li>**Ask Questions:** Prepare thoughtful questions to ask the interviewer.</li>
                  <li>**Follow Up:** Send a thank-you note or email within 24 hours.</li>
                </ul>
              </div>
            )}
          </div>

          {isInterviewActive && (
            <div className="flex flex-col gap-4 w-full">
              <h3 className="text-xl font-bold">AI Interview Question:</h3>
              <p className="text-gray-300">{currentQuestion}</p>
              <video ref={videoRef} className="w-full h-auto rounded-lg bg-black" autoPlay playsInline muted></video>
              {isLiveStreaming && (liveSession && (
                <div className="flex items-center gap-2 text-green-400">
                  <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse"></span> Live Interview Active
                </div>
              ))}
              {transcript && (
                <div className="mt-2 p-2 bg-gray-800 rounded-lg text-gray-300 text-sm">
                  <strong>You:</strong> {transcript}
                </div>
              )}
              {aiFeedback && (
                <div className="mt-4 p-3 bg-gray-800 rounded-lg text-gray-200">
                  <h4 className="font-semibold">AI Feedback:</h4>
                  <p>{aiFeedback}</p>
                </div>
              )}
              {isInterviewLoading && (
                <div className="mt-4 flex items-center gap-2 text-green-400">
                  <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>AI is thinking...</span>
                </div>
              )}
              {!isLiveStreaming && !isInterviewLoading && aiFeedback && (
                <button
                  onClick={handleEndInterview}
                  className="mt-4 px-6 py-3 bg-red-600 text-white rounded-lg shadow-md hover:bg-red-700 transition-colors"
                >
                  End Interview
                </button>
              )}

              {isLiveStreaming && (
                <button
                  onClick={handleEndInterview}
                  className="mt-4 px-6 py-3 bg-red-600 text-white rounded-lg shadow-md hover:bg-red-700 transition-colors"
                  disabled={isInterviewLoading}
                >
                  End Interview
                </button>
              )}


            </div>
          )}
        </div>
        <div className="mt-12 w-full">
          <p className="text-gray-500 text-sm">
            Powered by Google Gemini AI
          </p>
        </div>
      </div>
    </main>
  );
}
