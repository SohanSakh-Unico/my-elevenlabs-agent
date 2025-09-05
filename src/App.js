import React, { useState } from 'react';
import { useConversation } from '@elevenlabs/react';
import './App.css';
import { FiMic, FiPhone, FiLoader, FiPlayCircle } from 'react-icons/fi';

// A new component to beautifully display the JSON data from tool calls
const JsonViewer = ({ data }) => {
  if (!data) return null;

  return (
    <div className="json-viewer">
      {Object.entries(data).map(([key, value]) => {
        const valueToDisplay =
          typeof value === 'object' && value !== null
            ? JSON.stringify(value, null, 2) // Pretty print nested objects
            : String(value || 'N/A');

        return (
          <div key={key} className="json-entry">
            <span className="json-key">{key.replace(/_/g, ' ')}:</span>
            <span className="json-value">{valueToDisplay}</span>
          </div>
        );
      })}
    </div>
  );
};


const App = () => {
  const [toolLogs, setToolLogs] = useState([]);
  const [aiMessage, setAiMessage] = useState('');
  const [callStatus, setCallStatus] = useState('idle'); // 'idle', 'connecting', 'active', 'speaking'

  const { startSession, sendMessage, websocket } = useConversation({
    agentId: process.env.REACT_APP_AGENT_ID,
    onConnect: () => setCallStatus('active'),
    onDisconnect: () => setCallStatus('idle'),
    onMessage: (msg) => {
      console.log('AI Response:', msg);
      if (msg.message) {
        setAiMessage(msg.message);
      }
    },
    onError: (error) => {
      console.error('Error:', error);
      setAiMessage('An error occurred. Please try again.');
      setCallStatus('idle');
    },
    clientTools: {
      log_call_details: async (payload) => {
        console.log('Full payload received for call details:', payload);
        const details = payload.log_call_details;
        if (!details) {
          console.error('Call details object was not found in the payload.');
          return;
        }
        setToolLogs((prevLogs) => [
          ...prevLogs,
          { type: 'call_details', data: details },
        ]);
      },
    },
  });

  const startConversation = async () => {
    try {
      setCallStatus('connecting');
      await navigator.mediaDevices.getUserMedia({ audio: true });
      await startSession();
    } catch (error) {
      console.error('Error starting conversation:', error);
      setAiMessage('Failed to start conversation. Please check mic permissions.');
      setCallStatus('idle');
    }
  };

  const handleUserInput = (transcript) => {
    console.log(`User said: ${transcript}`);
    if (websocket && websocket.readyState === WebSocket.OPEN) {
      sendMessage(transcript);
    } else {
      console.warn('WebSocket connection is not open, message not sent');
    }
  };
  
  const handleStartSpeaking = () => {
    if (callStatus !== 'active') return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in your browser.");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    
    setCallStatus('speaking');

    recognition.onresult = (event) => {
      handleUserInput(event.results[0][0].transcript);
    };

    recognition.onend = () => {
      setCallStatus('active'); // Return to active after speaking
    };

    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      setCallStatus('active');
    };
    
    recognition.start();
  };


  return (
    <div className="app-container">
      <header className="app-header">
        <h1>Conversational AI Platform</h1>
        <div className={`status-indicator status-${callStatus}`}>
          {callStatus.replace('_', ' ')}
        </div>
      </header>

      <main className="main-content">
        <div className="card call-control-card">
          <h2>Call Controls</h2>
          <p>Start the conversation and speak your query.</p>
          <div className="button-group">
            <button
              onClick={startConversation}
              disabled={callStatus !== 'idle'}
              className="control-button start-button"
            >
              {callStatus === 'connecting' ? (
                <FiLoader className="icon-spin" />
              ) : (
                <FiPhone />
              )}
              {callStatus === 'connecting' ? 'Connecting...' : 'Start Call'}
            </button>
            <button
              onClick={handleStartSpeaking}
              disabled={callStatus !== 'active'}
              className="control-button speak-button"
            >
              <FiMic />
              {callStatus === 'speaking' ? 'Listening...' : 'Speak'}
            </button>
          </div>
        </div>

        <div className="card ai-response-card">
          <h2>AI Response</h2>
          <div className="ai-message-box">
             {aiMessage || 'AI is waiting for you to start the call...'}
          </div>
        </div>

        <div className="card tool-log-card">
          <h2>Live Tool Log</h2>
          <div className="tool-log-content">
            {toolLogs.length > 0 ? (
              toolLogs.map((log, index) => (
                <div key={index} className="log-item">
                  {log.type === 'call_details' && <JsonViewer data={log.data} />}
                </div>
              ))
            ) : (
              <p className="no-logs-message">No tools have been triggered yet.</p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;