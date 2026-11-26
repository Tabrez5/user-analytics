import { useState } from 'react';
import Sessions from './components/Sessions.jsx';
import Heatmap from './components/Heatmap.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('sessions');

  return (
    <div className="app">
      <header className="topbar">
        <h1>User Analytics</h1>
        <nav className="tabs">
          <button
            className={activeTab === 'sessions' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('sessions')}
          >
            Sessions
          </button>
          <button
            className={activeTab === 'heatmap' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('heatmap')}
          >
            Heatmap
          </button>
        </nav>
      </header>
      <main>{activeTab === 'sessions' ? <Sessions /> : <Heatmap />}</main>
    </div>
  );
}
