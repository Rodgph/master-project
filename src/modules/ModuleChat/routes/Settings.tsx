import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EdgeBackButton } from "../components/layout/EdgeBackButton";
import { RouteHeader } from "../components/layout/RouteHeader";
import { RouteButton } from "../components/buttons/RouteButton";
import { clearLoggedUser } from "../auth/loggedUser";
import {
  getPauseAnimatedMediaEnabled,
  setPauseAnimatedMediaEnabled,
  subscribePauseAnimatedMediaEnabled,
} from "../auth/mediaPerformanceSettings";
import "./Settings.css";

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
    <main className="settings-page">
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      <RouteHeader className="settings-header">
        <strong className="settings-title">Configuracoes</strong>
      </RouteHeader>

      <section className="settings-section">
        <RouteButton
          aria-pressed={isPauseAnimatedMediaEnabled}
          className="settings-button settings-toggle-button"
          onClick={togglePauseAnimatedMedia}
          type="button"
        >
          <span>Pausar video/gif</span>
          <span
            className={`settings-toggle-state ${isPauseAnimatedMediaEnabled ? "settings-toggle-state--on" : "settings-toggle-state--off"}`}
          >
            {isPauseAnimatedMediaEnabled ? "ON" : "OFF"}
          </span>
        </RouteButton>
        <RouteButton className="settings-button" type="button">
          Notificacoes
        </RouteButton>
        <RouteButton className="settings-button" type="button">
          Aparencia
        </RouteButton>
        <RouteButton className="settings-button settings-button--danger" onClick={logout} type="button">
          Sair da conta
        </RouteButton>
      </section>
    </main>
  );
}



