import { useNavigate } from "react-router-dom";
import { BookOpenCheck } from "lucide-react";
import PageHeader, { EmptyState } from "../components/PageHeader.jsx";

// Platzhalter: Interview-Vorbereitung folgt in einem späteren Schritt
export default function InterviewPreparation() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title="Interview-Vorbereitung" subtitle="Lernkarten, Fachfragen und Firmen-Briefings an einem Ort." />
      <EmptyState
        icon={BookOpenCheck}
        title="Kommt bald"
        text="Hier entsteht die gezielte Vorbereitung auf deine Interviews. Bis dahin kannst du im Interview-Simulator üben."
        action="Zum Interview-Simulator"
        onAction={() => navigate("/interview")}
      />
    </>
  );
}
