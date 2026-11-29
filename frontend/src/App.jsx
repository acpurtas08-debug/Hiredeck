import { Route, Routes, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import Sidebar from "./components/Sidebar.jsx";
import CommandPalette from "./components/CommandPalette.jsx";
import LiveBar from "./components/LiveBar.jsx";
import CommandCenter from "./pages/CommandCenter.jsx";
import Profile from "./pages/Profile.jsx";
import JobRadar from "./pages/JobRadar.jsx";
import Applications from "./pages/Applications.jsx";
import InterviewPreparation from "./pages/InterviewPreparation.jsx";
import Interview, { InterviewPrep } from "./pages/Interview.jsx";
import InterviewRoom from "./pages/InterviewRoom.jsx";
import InterviewReport from "./pages/InterviewReport.jsx";

export default function App() {
  const location = useLocation();

  // Der Interview-Raum ist ein eigener, dunkler Vollbild-Raum ohne Navigation
  if (/^\/interview\/[^/]+\/raum/.test(location.pathname)) {
    return (
      <Routes>
        <Route path="/interview/:id/raum" element={<InterviewRoom />} />
      </Routes>
    );
  }

  return (
    <div className="flex min-h-screen bg-page">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1400px] px-9 pt-7 pb-12">
          <LiveBar />
          {/* sanfter Seitenübergang: Fade + 8px Slide, 200 ms */}
          <motion.div key={"/" + location.pathname.split("/")[1]} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: "easeOut" }}>
            <Routes location={location}>
              <Route path="/" element={<CommandCenter />} />
              <Route path="/profil" element={<Profile />} />
              <Route path="/stellen" element={<JobRadar />} />
              {/* ein Route-Eintrag: Kanban bleibt stehen, Detail öffnet als Panel von rechts */}
              <Route path="/bewerbungen/:id?" element={<Applications />} />
              <Route path="/vorbereitung" element={<InterviewPreparation />} />
              <Route path="/vorbereitung/:id" element={<InterviewPreparation />} />
              <Route path="/interview" element={<Interview />} />
              <Route path="/interview/:id" element={<InterviewPrep />} />
              <Route path="/interview/:id/bericht" element={<InterviewReport />} />
            </Routes>
          </motion.div>
        </div>
      </main>
      <CommandPalette />
    </div>
  );
}
