import { IoChevronDown } from "react-icons/io5";
import { useState, useRef, useEffect } from "react";
import { EdgeBackButton } from "../Components/EdgeBackButton";
import { getLoggedUser } from "../auth/loggedUser";
import { getPrivacySettings, updatePrivacySettings } from "../auth/profileService";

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
    { value: "online", label: "Online", color: "#00FF66" },
    { value: "away", label: "Ausente", color: "#FF7F50" },
    { value: "busy", label: "NÃ£o perturbe", color: "#C7001B" },
    { value: "offline", label: "Offline", color: "#888888" },
  ];

  const currentStatus = statusOptions.find(option => option.value === selectedStatus);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setStatusDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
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
        setError(err instanceof Error ? err.message : "Falha ao carregar configuraÃ§Ãµes");
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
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
        <strong style={{ color: "#f5f5f5", fontSize: "14px" }}>Privacidade</strong>
      </header>

      {loading ? (
        <div style={{ textAlign: "center", padding: "20px", color: "#f5f5f5" }}>
          Carregando...
        </div>
      ) : (
        <>
          {error && (
            <div style={{
              backgroundColor: "#ff4444",
              color: "#ffffff",
              padding: "8px 12px",
              borderRadius: "8px",
              fontSize: "12px",
              marginBottom: "8px"
            }}>
              {error}
            </div>
          )}

          <section
            style={{
              backgroundColor: "#020202",
              borderRadius: "18px",
              color: "#f5f5f5",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              padding: "14px",
            }}
          >
            <label style={{ alignItems: "center", display: "flex", justifyContent: "space-between" }}>
              <span>Conta privada</span>
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={handlePrivateChange}
                disabled={saving}
              />
            </label>
            <label style={{ alignItems: "center", display: "flex", justifyContent: "space-between" }}>
              <span>Status online</span>
              <div ref={dropdownRef} style={{ position: "relative" }}>
                <button
                  onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
                  disabled={saving}
                  style={{
                    alignItems: "center",
                    backgroundColor: "#101010",
                    border: "none",
                    borderRadius: "8px",
                    color: "#f5f5f5",
                    cursor: saving ? "not-allowed" : "pointer",
                    display: "flex",
                    gap: "8px",
                    padding: "6px 12px",
                    fontSize: "12px",
                    minWidth: "120px",
                    justifyContent: "space-between",
                  }}
                  type="button"
                >
                  <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span
                      style={{
                        backgroundColor: currentStatus?.color || "#00FF66",
                        borderRadius: "50%",
                        display: "inline-block",
                        height: "8px",
                        width: "8px",
                      }}
                    />
                    {currentStatus?.label || "Online"}
                  </span>
                  <IoChevronDown
                    style={{
                      transition: "transform 0.2s ease",
                      transform: statusDropdownOpen ? "rotate(180deg)" : "rotate(0deg)",
                    }}
                  />
                </button>

                {statusDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "100%",
                      right: "0",
                      marginTop: "4px",
                      backgroundColor: "#1a1a1a",
                      border: "1px solid #333",
                      borderRadius: "8px",
                      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.3)",
                      zIndex: 1000,
                      minWidth: "140px",
                    }}
                  >
                    {statusOptions.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => handleStatusChange(option.value)}
                        disabled={saving}
                        style={{
                          alignItems: "center",
                          backgroundColor: "transparent",
                          border: "none",
                          color: "#f5f5f5",
                          cursor: saving ? "not-allowed" : "pointer",
                          display: "flex",
                          gap: "8px",
                          padding: "8px 12px",
                          width: "100%",
                          fontSize: "12px",
                          justifyContent: "flex-start",
                        }}
                        type="button"
                        onMouseEnter={(e) => {
                          if (!saving) e.currentTarget.style.backgroundColor = "#2a2a2a";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = "transparent";
                        }}
                      >
                        <span
                          style={{
                            backgroundColor: option.color,
                            borderRadius: "50%",
                            display: "inline-block",
                            height: "8px",
                            width: "8px",
                          }}
                        />
                        {option.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </label>
            <label style={{ alignItems: "center", display: "flex", justifyContent: "space-between" }}>
              <span>Permitir mensagens</span>
              <input
                type="checkbox"
                checked={allowMessages}
                onChange={handleMessagesChange}
                disabled={saving}
              />
            </label>
          </section>
        </>
      )}
    </main>
  );
}

