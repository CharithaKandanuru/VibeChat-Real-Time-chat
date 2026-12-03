import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import Chat from './components/Chat';
import Home from './components/Home';
import './App.css';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<MainApp />} />
        <Route path="/chat/:userId" element={<MainApp />} />
      </Routes>
    </Router>
  );
}

function MainApp() {
  const navigate = useNavigate();
  const location = useLocation();
  const isChatRoute = location.pathname.startsWith('/chat/');

  console.log('MainApp render:', { pathname: location.pathname, isChatRoute });

  return (
    <div style={{ width: '100%' }}>
      {isChatRoute ? (
        <Chat 
          navigateToHome={() => navigate('/')}
          userId={parseInt(location.pathname.split('/')[2])}
        />
      ) : (
        <Home 
          onNavigateToChat={(userId) => {
            console.log('Navigating to chat:', userId);
            navigate(`/chat/${userId}`);
          }}
        />
      )}
    </div>
  );
}

export default App;
