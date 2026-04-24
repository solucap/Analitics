import { useState } from "react";
import MovedesckDashboard from "./movidesk-dashboard";
import LoginPage from "./LoginPage";

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("token") || "");
  const [user, setUser] = useState(() => {
    const saved = sessionStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  });

  const handleLogin = (newToken, userData) => {
    setToken(newToken);
    setUser(userData);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    setToken("");
    setUser(null);
  };

  if (!token) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return <MovedesckDashboard token={token} user={user} onLogout={handleLogout} />;
}

export default App;
