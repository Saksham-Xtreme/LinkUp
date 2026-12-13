import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Button, TextField, Typography, Box, Card, CardContent } from "@mui/material";
import VideoCallIcon from "@mui/icons-material/VideoCall";
import KeyboardIcon from "@mui/icons-material/Keyboard";
import RestoreIcon from '@mui/icons-material/Restore';
import { useAuth } from "../contexts/useAuth";
import Footer from '../components/Footer';
import "../styles/home.css"; // Ensure this path matches where your CSS file is saved

const formatMeetingDuration = (seconds) => {
  const totalSeconds = Math.max(0, Number(seconds) || 0);
  if (totalSeconds < 60) return "<1 min";
  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${totalMinutes} min`;
  return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`;
};

const createMeetingCode = () => {
  const alphabet = "abcdefghijklmnopqrstuvwxyz123456789";
  const code = [];
  while (code.length < 6) {
    const randomValues = new Uint8Array(16);
    crypto.getRandomValues(randomValues);
    for (const value of randomValues) {
      if (value < 245) code.push(alphabet[value % alphabet.length]);
      if (code.length === 6) break;
    }
  }
  return code.join("");
};

export default function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  const [roomCode, setRoomCode] = useState("");
  const { getHistoryOfUser } = useAuth();
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlToken = params.get("token");
    if (urlToken) {
      localStorage.setItem("token", urlToken);
      navigate("/home", { replace: true });
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) return undefined;

    let active = true;
    getHistoryOfUser()
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data)) setHistory(data);
        else if (Array.isArray(data?.history)) setHistory(data.history);
        else if (Array.isArray(data?.meetingHistory)) setHistory(data.meetingHistory);
        else setHistory([]);
      })
      .catch((error) => {
        console.error("Error fetching history:", error);
        if (active) {
          setHistory([]);
          setHistoryError(true);
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => { active = false; };
  }, [location.search, navigate, getHistoryOfUser]);

  const handleCreateMeeting = () => {
    const newRoomCode = createMeetingCode();
    navigate(`/room/${newRoomCode}`);
  };

  const handleJoinMeeting = () => {
    if (roomCode.trim()) {
      navigate(`/room/${roomCode.trim()}`);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    navigate("/auth");
  };

  return (
    // Replaced inline 'sx' with 'className="homePage"'
    <Box className="homePage">
      
      {/* Navbar */}
      <nav className="homeNav">
        <Box className="navLeft">
          <img src="/Logo.png" className="navLogo" alt="LinkUp Logo" />
          <Typography className="navTitle">LinkUp</Typography>
        </Box>
        <Button variant="outlined" onClick={handleLogout} className="logoutBtn">
          Logout
        </Button>
      </nav>

      {/* Main Content Area */}
      <Box className="contentWrapper">
        <Box className="homeContainer">
          
          {/* Left Side - Meeting Controls */}
          <Box className="heroSection">
            <Typography className="heroTitle">
                Deeply connected. <br/> No matter the distance.
            </Typography>
            
            <Typography className="heroSubtitle">
                Share a smile, a laugh, and a moment with the ones who matter most. LinkUp is where hearts meet.
            </Typography>

            <Box className="meetingControls">
              <Button
                variant="contained"
                startIcon={<VideoCallIcon />}
                onClick={handleCreateMeeting}
                className="newMeetingBtn"
              >
                Start a Moment
              </Button>

              <Box className="joinInput">
                <KeyboardIcon className="keyboardIcon" />
                <TextField
                  variant="standard"
                  placeholder="Enter 6-character code"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toLowerCase().replace(/[^a-z1-9]/g, "").slice(0, 6))}
                  InputProps={{ disableUnderline: true }}
                  inputProps={{ maxLength: 6, autoCapitalize: "none", spellCheck: false }}
                  className="roomInput"
                />
              </Box>

              {roomCode && (
                <Button onClick={handleJoinMeeting} disabled={roomCode.length !== 6} className="joinBtn">
                  Join
                </Button>
              )}
            </Box>
          </Box>

          <Box className="graphicSection">
            <Box className="historyContainer">
              
              <Typography className="historyHeader">
                <RestoreIcon className="historyIcon" /> Your Recent Connections
              </Typography>

              <Box className="historyList">
                {historyLoading ? (
                  <Typography className="emptyHistoryText">Loading your meeting history…</Typography>
                ) : historyError ? (
                  <Typography className="emptyHistoryText">Meeting history could not load. Refresh to try again.</Typography>
                ) : Array.isArray(history) && history.length > 0 ? (
                  history.map((meeting, index) => (
                    <Card key={index} className="historyCard">
                      <CardContent className="historyCardContent">
                        <Box>
                          <Typography className="historyRoomText">
                            Room: {meeting.meeting_code}
                          </Typography>
                          <Typography className="historyDateText">
                            {new Date(meeting.date).toLocaleDateString()} at {new Date(meeting.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            {meeting.duration_seconds !== null && meeting.duration_seconds !== undefined && Number.isFinite(Number(meeting.duration_seconds)) && ` · ${formatMeetingDuration(meeting.duration_seconds)}`}
                          </Typography>
                        </Box>
                        <Button 
                          variant="outlined" 
                          onClick={() => navigate(`/room/${meeting.meeting_code}`)}
                          className="rejoinBtn"
                        >
                          Rejoin
                        </Button>
                      </CardContent>
                    </Card>
                  ))
                ) : (
                  <Typography className="emptyHistoryText">
                    No recent meetings found. Create one to get started!
                  </Typography>
                )}
              </Box>

            </Box>
          </Box>

        </Box>
      </Box>
      <Footer />
    </Box>
  );
}
