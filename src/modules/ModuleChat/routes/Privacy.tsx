import { useState, useRef, useEffect } from "react";
import { EdgeBackButton } from "../components/layout/EdgeBackButton";
import { RouteHeader } from "../components/layout/RouteHeader";
import { RouteButton } from "../components/buttons/RouteButton";
import { getLoggedUser } from "../auth/loggedUser";
import { getPrivacySettings, updatePrivacySettings } from "../auth/profileService";
import "./Privacy.css";

export function Privacy() {
  const loggedUser = getLoggedUser();
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState("online");
  const [isPrivate, setIsPrivate] = useState(false);
  const [allowMessages, setAllowMessages] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const statusOptions = [
    { value: "online", label: "Online" },
    { value: "away", label: "Ausente" },
    { value: "busy", label: "Nao perturbe" },
    { value: "offline", label: "Offline" },
  ];

  const currentStatus = statusOptions.find((option) => option.value === selectedStatus);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setStatusDropdownOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    async function loadSettings() {
      if (!loggedUser?.id) {
        setLoading(false);
        return;
      }

      try {
        const settings = await getPrivacySettings(loggedUser.id);
        setSelectedStatus(settings.onlineStatus);
        setIsPrivate(settings.isPrivate);
        setAllowMessages(settings.allowMessages);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Falha ao carregar configuracoes");
      } finally {
        setLoading(false);
      }
    }

    void loadSettings();
  }, [loggedUser?.id]);

  async function saveSettings(nextValues?: {
    allowMessages?: boolean;
    isPrivate?: boolean;
    onlineStatus?: string;
  }) {
    if (!loggedUser?.id || saving) return;

    setSaving(true);
    setError(null);

    try {
      const savedSettings = await updatePrivacySettings(loggedUser.id, {
        isPrivate: nextValues?.isPrivate ?? isPrivate,
        allowMessages: nextValues?.allowMessages ?? allowMessages,
        onlineStatus: nextValues?.onlineStatus ?? selectedStatus,
      });
      setIsPrivate(savedSettings.isPrivate);
      setAllowMessages(savedSettings.allowMessages);
      setSelectedStatus(savedSettings.onlineStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar configuracoes");
    } finally {
      setSaving(false);
    }
  }

  function handleStatusChange(status: string) {
    setSelectedStatus(status);
    setStatusDropdownOpen(false);
    void saveSettings({ onlineStatus: status });
  }

  function handlePrivateChange() {
    const newValue = !isPrivate;
    setIsPrivate(newValue);
    void saveSettings({ isPrivate: newValue });
  }

  function handleMessagesChange() {
    const newValue = !allowMessages;
    setAllowMessages(newValue);
    void saveSettings({ allowMessages: newValue });
  }

  return (
    <main className="privacy-page">
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      <RouteHeader className="privacy-header">
        <strong className="privacy-title">Privacidade</strong>
      </RouteHeader>

      {loading ? (
        <div className="privacy-loading">Carregando...</div>
      ) : (
        <>
          {error && <div className="privacy-error">{error}</div>}

          <section className="privacy-section">
            <label className="privacy-row">
              <span>Conta privada</span>
              <input checked={isPrivate} disabled={saving} onChange={handlePrivateChange} type="checkbox" />
            </label>

            <label className="privacy-row">
              <span>Status online</span>
              <div className="privacy-status-wrap" ref={dropdownRef}>
                <RouteButton
                  className="privacy-status-button"
                  disabled={saving}
                  onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
                  type="button"
                >
                  <span className="privacy-status-current">
                    <span
                      className={`privacy-status-dot privacy-status-dot--${currentStatus?.value || "online"}`}
                    />
                    {currentStatus?.label || "Online"}
                  </span>
                </RouteButton>

                {statusDropdownOpen && (
                  <div className="privacy-status-menu">
                    {statusOptions.map((option) => (
                      <RouteButton
                        className="privacy-status-option"
                        disabled={saving}
                        key={option.value}
                        onClick={() => handleStatusChange(option.value)}
                        type="button"
                      >
                        <span className={`privacy-status-dot privacy-status-dot--${option.value}`} />
                        {option.label}
                      </RouteButton>
                    ))}
                  </div>
                )}
              </div>
            </label>

            <label className="privacy-row">
              <span>Permitir mensagens</span>
              <input
                checked={allowMessages}
                disabled={saving}
                onChange={handleMessagesChange}
                type="checkbox"
              />
            </label>
          </section>
        </>
      )}
    </main>
  );
}


