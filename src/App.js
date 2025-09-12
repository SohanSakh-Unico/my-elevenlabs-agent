import { React, useState } from 'react';
import { useConversation } from '@elevenlabs/react';
import './App.css';
import { FiMic, FiPhone, FiLoader, FiPlayCircle, FiDownload } from 'react-icons/fi';
import Papa from 'papaparse';

// This component is now being used again for the preview!
const JsonViewer = ({ data }) => {
  if (!data) return null;

  return (
    <div className="json-viewer">
      {Object.entries(data).map(([key, value]) => {
        const valueToDisplay =
          typeof value === 'object' && value !== null
            ? JSON.stringify(value, null, 2)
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
  const [aiMessage, setAiMessage] = useState('');
  const [callStatus, setCallStatus] = useState('idle');

  const [previewData, setPreviewData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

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
      setCallStatus('active');
    };
    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      setCallStatus('active');
    };
    recognition.start();
  };

  const handleLoadData = async () => {
    setIsLoading(true);
    setError(null);
    setPreviewData([]);
    try {
      const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:8080/api'; // Ensure this port is correct
      const response = await fetch(`${apiUrl}/downloadCSV`);
      if (!response.ok) {
        throw new Error(`Failed to fetch data: ${response.statusText}`);
      }
      const csvText = await response.text();
      
      Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          setPreviewData(results.data);
        },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadCsv = () => {
    if (previewData.length === 0) return;
    
    const csv = Papa.unparse(previewData);
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const timestamp = new Date().toISOString().slice(0, 10);
    link.setAttribute('download', `calls-export-${timestamp}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  // NEW: A helper function to render cell content intelligently
  const renderCellContent = (cellValue) => {
    // Check if the cell value is a string and looks like a JSON object
    if (typeof cellValue === 'string' && cellValue.startsWith('{') && cellValue.endsWith('}')) {
      try {
        const parsedJson = JSON.parse(cellValue);
        // If it parses successfully, use the JsonViewer component
        return <JsonViewer data={parsedJson} />;
      } catch (e) {
        // If it fails to parse, it's just a regular string
        return cellValue;
      }
    }
    // For all other data types (numbers, etc.), return as is
    return cellValue;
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
              {callStatus === 'connecting' ? <FiLoader className="icon-spin" /> : <FiPhone />}
              {callStatus === 'connecting' ? 'Connecting...' : 'Start Call'}
            </button>
            {/* <button
              onClick={handleStartSpeaking}
              disabled={callStatus !== 'active'}
              className="control-button speak-button"
            >
              <FiMic />
              {callStatus === 'speaking' ? 'Listening...' : 'Speak'}
            </button> */}
          </div>
        </div>
        <div className="card ai-response-card">
          <h2>AI Response</h2>
          <div className="ai-message-box">
             {aiMessage || 'AI is waiting for you to start the call...'}
          </div>
        </div>
        <div className="card data-export-card">
          <div className="card-header">
            <h2>Data Export</h2>
          </div>
          <p>Load records from the database to preview them before downloading.</p>
          <div className="button-group" style={{ marginBottom: '20px' }}>
            <button onClick={handleLoadData} disabled={isLoading} className="control-button">
              {isLoading && <FiLoader className="icon-spin" />}
              {isLoading ? 'Loading Data...' : 'Load & Preview Data'}
            </button>
            <button onClick={handleDownloadCsv} disabled={previewData.length === 0} className="control-button download-button">
              <FiDownload />
              Download CSV
            </button>
          </div>
          <div className="preview-content">
            {error && <p className="no-logs-message" style={{ color: 'red' }}>Error: {error}</p>}
            {previewData.length > 0 ? (
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      {Object.keys(previewData[0]).map((header) => <th key={header}>{header}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.map((row, index) => (
                      <tr key={index}>
                        {/* MODIFIED: Use the new render function for each cell */}
                        {Object.values(row).map((cell, cellIndex) => (
                          <td key={cellIndex}>{renderCellContent(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              !isLoading && !error && <p className="no-logs-message">Click "Load & Preview Data" to see records.</p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;