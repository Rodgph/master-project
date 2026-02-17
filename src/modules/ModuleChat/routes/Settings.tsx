import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EdgeBackButton } from "../Components/EdgeBackButton";
import { clearLoggedUser } from "../auth/loggedUser";
import {
  getPauseAnimatedMediaEnabled,
  setPauseAnimatedMediaEnabled,
  subscribePauseAnimatedMediaEnabled,
} from "../auth/mediaPerformanceSettings";

export function Settings() {
  const navigate = useNavigate();
  const [isPauseAnimatedMediaEnabled, setIsPauseAnimatedMediaEnabled] = useState<boolean>(() =>
    getPauseAnimatedMediaEnabled(),
  );

  useEffect(() => {
    return subscribePauseAnimatedMediaEnabled((isEnabled) => {
      setIsPauseAnimatedMediaEnabled(isEnabled);
    });
  }, []);

  function logout() {
    clearLoggedUser();
    navigate("/login", { replace: true });
  }

  function togglePauseAnimatedMedia() {
    setPauseAnimatedMediaEnabled(!isPauseAnimatedMediaEnabled);
  }

  return (
    <main
      style={{
        backgroundColor: "#000000",
        borderRadius: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        maxWidth: "400px",
        minHeight: "100vh",
        padding: "8px",
        position: "relative",
        width: "100%",
      }}
    >
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      <header
        style={{
          alignItems: "center",
          backgroundColor: "#020202",
          borderRadius: "18px",
          display: "flex",
          gap: "10px",
          padding: "10px",
        }}
      >
        <strong style={{ color: "#f5f5f5", fontSize: "14px" }}>Configuracoes</strong>
      </header>

      <section
        style={{
          backgroundColor: "#020202",
          borderRadius: "18px",
          color: "#f5f5f5",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          padding: "14px",
        }}
      >
        <button
          aria-pressed={isPauseAnimatedMediaEnabled}
          onClick={togglePauseAnimatedMedia}
          style={{
            alignItems: "center",
            backgroundColor: "transparent",
            border: "1px solid #2b2b2b",
            borderRadius: "10px",
            color: "#f5f5f5",
            cursor: "pointer",
            display: "flex",
            justifyContent: "space-between",
            maxHeight: "none",
            maxWidth: "none",
            minHeight: "38px",
            minWidth: "100%",
            padding: "0 10px",
            width: "100%",
          }}
          type="button"
        >
          <span>Pausar video/gif</span>
          <span
            style={{
              color: isPauseAnimatedMediaEnabled ? "#00ff66" : "#8a8a8a",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            {isPauseAnimatedMediaEnabled ? "ON" : "OFF"}
          </span>
        </button>
        <button
          style={{
            backgroundColor: "transparent",
            border: "1px solid #2b2b2b",
            borderRadius: "10px",
            color: "#f5f5f5",
            cursor: "pointer",
            maxHeight: "none",
            maxWidth: "none",
            minHeight: "38px",
            minWidth: "100%",
            width: "100%",
          }}
          type="button"
        >
          Notificacoes
        </button>
        <button
          style={{
            backgroundColor: "transparent",
            border: "1px solid #2b2b2b",
            borderRadius: "10px",
            color: "#f5f5f5",
            cursor: "pointer",
            maxHeight: "none",
            maxWidth: "none",
            minHeight: "38px",
            minWidth: "100%",
            width: "100%",
          }}
          type="button"
        >
          Aparencia
        </button>
        <button
          onClick={logout}
          style={{
            backgroundColor: "#2a1010",
            border: "1px solid #5a1e1e",
            borderRadius: "10px",
            color: "#ffacac",
            cursor: "pointer",
            maxHeight: "none",
            maxWidth: "none",
            minHeight: "38px",
            minWidth: "100%",
            width: "100%",
          }}
          type="button"
        >
          Sair da conta
        </button>
      </section>
    </main>
  );
}
