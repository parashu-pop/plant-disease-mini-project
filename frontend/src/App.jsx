import React, { useState, useEffect, useRef } from 'react'
import './App.css'

function App() {
  const [selectedFile, setSelectedFile] = useState(null)
  const [prediction, setPrediction] = useState(null)
  const [explanation, setExplanation] = useState(null)
  const [sources, setSources] = useState([])
  const [previewUrl, setPreviewUrl] = useState(null)
  const [messages, setMessages] = useState([
    { id: 1, role: 'assistant', text: 'Hello — I am your assistant. Ask me about the model or how to run training.', time: Date.now() }
  ])
  const [chatInput, setChatInput] = useState('')
  const chatBodyRef = useRef(null)
  const [chatOpen, setChatOpen] = useState(false)

  // create object URL for image preview


  const uploadAndPredict = async () => {
    if (!selectedFile) return alert('pick a file first')
    const fd = new FormData()
    fd.append('image', selectedFile)
    setPrediction('loading')
    const res = await fetch('/api/predict', { method: 'POST', body: fd })
    if (!res.ok) {
      // try parse json error or text
      let txt
      try { txt = await res.json(); } catch (e) { txt = await res.text(); }
      setPrediction({ error: txt })
      return
    }
    const json = await res.json()
    // Expecting { predictions: [ { class, prob }, ... ] }
    if (json && Array.isArray(json.predictions) && json.predictions.length > 0) {
      const top = json.predictions[0]
      setPrediction({ topClass: top.class, prob: top.prob })
    } else {
      setPrediction({ error: 'no_predictions' })
    }
    // clear previous explanation when new predict run
    setExplanation(null)
    setSources([])
  }

  const explainImage = async () => {
    if (!selectedFile) return alert('pick a file first')
    const fd = new FormData()
    fd.append('file', selectedFile)
    setExplanation('loading')
    const res = await fetch('/api/explain', { method: 'POST', body: fd })
    if (!res.ok) {
      let txt
      try { txt = await res.json(); } catch (e) { txt = await res.text(); }
      setExplanation({ error: txt })
      return
    }
    const json = await res.json()
    // expected { prediction: {class,prob}, explanation: str, sources: [...] }
    setPrediction(json.prediction ?? null)
    setExplanation(json.explanation ?? null)
    setSources(json.sources ?? [])
  }
  // update preview URL when file changes
  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(selectedFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [selectedFile])

  // helper: scroll chat to bottom
  const scrollChatToBottom = () => {
    try {
      const el = chatBodyRef.current
      if (el) el.scrollTop = el.scrollHeight
    } catch (e) {}
  }

  useEffect(() => { scrollChatToBottom() }, [messages])

  const sendMessage = () => {
    const text = chatInput.trim()
    if (!text) return
    const id = Date.now()
    const msg = { id, role: 'user', text, time: Date.now() }
    setMessages(prev => [...prev, msg])
    setChatInput('')
    // simulated assistant reply (UI-only)
    setTimeout(() => {
      const reply = { id: Date.now()+2, role: 'assistant', text: `This is a demo assistant (UI-only). I received: "${text}"`, time: Date.now() }
      setMessages(prev => [...prev, reply])
    }, 600)
  }


  return (
    <div className="App">
      <div className="workspace">
        <div className="card">
          <h1>Plant Disease Prediction</h1>
          <div className="section">
            <h3>Predict</h3>
            <div className="controls">
              <input className="file-input" type="file" accept="image/*" onChange={e => setSelectedFile(e.target.files?.[0] ?? null)} />
              <button className="btn primary" onClick={uploadAndPredict} disabled={!selectedFile}>Upload & Predict</button>
              <button className="btn" onClick={explainImage} disabled={!selectedFile}>Explain</button>
            </div>
            {previewUrl && (
              <div className="preview-wrap">
                <img src={previewUrl} alt="preview" className="preview" />
              </div>
            )}
            <div className="result">
              {prediction === null && <div className="muted">no prediction yet</div>}
              {prediction === 'loading' && <div className="muted">Predicting…</div>}
              {explanation === 'loading' && <div className="muted">Generating explanation…</div>}
              {prediction && prediction.error && (
                <div className="error">Error: {typeof prediction.error === 'string' ? prediction.error : JSON.stringify(prediction.error)}</div>
              )}
              {prediction && prediction.topClass && (
                <div className="top-result">
                  <div className="label">{prediction.topClass}</div>
                  <div className="prob">{(prediction.prob * 100).toFixed(2)}%</div>
                </div>
              )}
              {explanation && explanation.error && (
                <div className="error">Explanation Error: {typeof explanation.error === 'string' ? explanation.error : JSON.stringify(explanation.error)}</div>
              )}
              {explanation && typeof explanation === 'string' && explanation !== 'loading' && (
                <div className="explanation">
                  <h4>Explanation</h4>
                  <div className="explain-text">{explanation}</div>
                  {sources && sources.length > 0 && (
                    <div className="sources">
                      <h5>Sources</h5>
                      <ul>
                        {sources.map(s => (
                          <li key={s.id}><strong>{s.source ?? `doc-${s.id}`}</strong>: {s.text?.slice(0, 200)}{s.text && s.text.length > 200 ? '…' : ''}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <aside className={`chat-panel ${chatOpen ? 'open' : ''}`} aria-hidden={!chatOpen}>
          <div className="chat-header">
            <div>
              <strong>Assistant</strong>
              <div className="muted">Model & training help</div>
            </div>
          </div>
          <div className="chat-body" id="chat-body" ref={chatBodyRef}>
            {messages.map(m => (
              <div key={m.id} className={`chat-msg ${m.role}`}>
                <div className="bubble">
                  <div className="msg-text">{m.text}</div>
                  <div className="msg-time muted">{new Date(m.time).toLocaleTimeString()}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="chat-input">
            <input value={chatInput} onChange={e => setChatInput(e.target.value)} placeholder="Ask about the model or how to train..." onKeyDown={e => { if (e.key === 'Enter') sendMessage() }} />
            <button className="btn" onClick={() => sendMessage()} disabled={!chatInput.trim()}>Send</button>
          </div>
        </aside>
      </div>
      {/* chat toggle and backdrop */}
      <div className={`chat-backdrop ${chatOpen ? 'visible' : ''}`} onClick={() => setChatOpen(false)} />
      <button className="chat-toggle" aria-label="Open chat" onClick={() => setChatOpen(true)}>Chat</button>
    </div>
  )
}

export default App

// local UI-only chat send handler (simulated assistant reply)
function sendMessage() {
  // no-op placeholder replaced at render-time by closure below
}

