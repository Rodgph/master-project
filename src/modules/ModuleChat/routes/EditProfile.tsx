import {
  type ChangeEvent,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { EdgeBackButton } from "../components/layout/EdgeBackButton";
import { Navigate } from "react-router-dom";
import {
  getLoggedUser,
  setLoggedUser,
  type LoggedUser,
  type LoggedUserBannerType,
} from "../auth/loggedUser";
import { RouteButton } from "../components/buttons/RouteButton";
import {
  getLoggedUserProfileById,
  updateLoggedUserProfile,
} from "../auth/profileService";
import { listActiveStoriesByProfile } from "../auth/storyService";
import { usePauseAnimatedMedia } from "../hooks/usePauseAnimatedMedia";
import "./ViewProfileInChat.css";
import "./EditProfile.css";

type AvatarAdjustState = {
  offsetX: number;
  offsetY: number;
  zoom: number;
};

type BackgroundMediaType = LoggedUserBannerType;

type BackgroundMediaState = {
  src: string;
  type: BackgroundMediaType;
} | null;

type BackgroundPickerType = "banner" | "color";

const INITIAL_AVATAR_ADJUST: AvatarAdjustState = {
  offsetX: 0,
  offsetY: 0,
  zoom: 1,
};

function updateAdjustState(
  previousState: AvatarAdjustState,
  field: keyof AvatarAdjustState,
  value: number,
) {
  return {
    ...previousState,
    [field]: value,
  };
}

function toNumber(value: string) {
  return Number(value);
}

function getBackgroundFromUser(loggedUser: LoggedUser | null): BackgroundMediaState {
  if (!loggedUser?.bannerType || !loggedUser.bannerValue) {
    return null;
  }

  return {
    src: loggedUser.bannerValue,
    type: loggedUser.bannerType,
  };
}

async function renderAdjustedAvatar(
  sourceUrl: string,
  adjustState: AvatarAdjustState,
) {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const nextImage = new Image();
    nextImage.crossOrigin = "anonymous";
    nextImage.onload = () => resolve(nextImage);
    nextImage.onerror = () => reject(new Error("Falha ao carregar a imagem para ajuste."));
    nextImage.src = sourceUrl;
  });

  const canvas = document.createElement("canvas");
  const canvasSize = 512;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Falha ao preparar ajuste da imagem.");
  }

  canvas.width = canvasSize;
  canvas.height = canvasSize;

  const baseScale = Math.max(
    canvasSize / image.naturalWidth,
    canvasSize / image.naturalHeight,
  );
  const appliedScale = baseScale * adjustState.zoom;
  const drawWidth = image.naturalWidth * appliedScale;
  const drawHeight = image.naturalHeight * appliedScale;
  const drawX = (canvasSize - drawWidth) / 2 + adjustState.offsetX;
  const drawY = (canvasSize - drawHeight) / 2 + adjustState.offsetY;

  context.clearRect(0, 0, canvasSize, canvasSize);
  context.drawImage(image, drawX, drawY, drawWidth, drawHeight);

  return canvas.toDataURL("image/png");
}

export function EditProfile() {
  const isPauseAnimatedMediaEnabled = usePauseAnimatedMedia();
  const initialLoggedUser = useMemo(() => getLoggedUser(), []);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarMenuContainerRef = useRef<HTMLDivElement | null>(null);
  const backgroundBannerInputRef = useRef<HTMLInputElement | null>(null);
  const backgroundColorInputRef = useRef<HTMLInputElement | null>(null);
  const backgroundMenuRef = useRef<HTMLDivElement | null>(null);

  const [loggedUser, setLoggedUserState] = useState<LoggedUser | null>(
    initialLoggedUser,
  );
  const [userName, setUserName] = useState(initialLoggedUser?.userName ?? "");
  const [bio, setBio] = useState(initialLoggedUser?.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(initialLoggedUser?.avatarUrl ?? "");
  const [avatarAdjustState, setAvatarAdjustState] = useState<AvatarAdjustState>(
    INITIAL_AVATAR_ADJUST,
  );
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false);
  const [isAvatarAdjustOpen, setIsAvatarAdjustOpen] = useState(false);
  const [backgroundMedia, setBackgroundMedia] = useState<BackgroundMediaState>(() =>
    getBackgroundFromUser(initialLoggedUser),
  );
  const [isBackgroundMenuOpen, setIsBackgroundMenuOpen] = useState(false);
  const [backgroundMenuPosition, setBackgroundMenuPosition] = useState({
    x: 0,
    y: 0,
  });
  const [isApplyingAvatarAdjust, setIsApplyingAvatarAdjust] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [storyIndicatorsCount, setStoryIndicatorsCount] = useState(0);
  const isAnimatedBackgroundPaused =
    isPauseAnimatedMediaEnabled &&
    (backgroundMedia?.type === "video" || backgroundMedia?.type === "gif");

  if (!loggedUser) {
    return <Navigate replace to="/login" />;
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!loggedUser) {
      return;
    }

    setFeedbackMessage("");
    setIsSaving(true);

    try {
      const updatedLoggedUser = await updateLoggedUserProfile(loggedUser.id, {
        avatarUrl,
        bannerType: backgroundMedia?.type ?? null,
        bannerValue: backgroundMedia?.src ?? "",
        bio,
        userName,
      });

      setLoggedUser(updatedLoggedUser);
      setLoggedUserState(updatedLoggedUser);
      setUserName(updatedLoggedUser.userName);
      setBio(updatedLoggedUser.bio);
      setAvatarUrl(updatedLoggedUser.avatarUrl);
      setBackgroundMedia(getBackgroundFromUser(updatedLoggedUser));
      setFeedbackMessage("Perfil atualizado com sucesso.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Falha ao atualizar perfil.";
      setFeedbackMessage(message);
    } finally {
      setIsSaving(false);
    }
  }

  function openAvatarUrlPrompt() {
    const nextAvatarUrl = window.prompt("Cole a URL da imagem", avatarUrl);

    if (nextAvatarUrl !== null) {
      setAvatarUrl(nextAvatarUrl.trim());
      setAvatarAdjustState(INITIAL_AVATAR_ADJUST);
      setFeedbackMessage("");
    }

    setIsAvatarMenuOpen(false);
  }

  function openAvatarFileExplorer() {
    avatarFileInputRef.current?.click();
    setIsAvatarMenuOpen(false);
  }

  function handleAvatarFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
        setAvatarAdjustState(INITIAL_AVATAR_ADJUST);
        setFeedbackMessage("");
      }
    };

    reader.onerror = () => {
      setFeedbackMessage("Falha ao ler o arquivo de imagem.");
    };

    reader.readAsDataURL(file);
    event.target.value = "";
  }

  function openAvatarContextMenu(event: ReactMouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsBackgroundMenuOpen(false);
    setIsAvatarMenuOpen(true);
  }

  function openAvatarAdjustMenu() {
    if (!avatarUrl) {
      setFeedbackMessage("Selecione uma imagem para ajustar.");
      setIsAvatarMenuOpen(false);
      return;
    }

    setIsAvatarAdjustOpen(true);
    setIsAvatarMenuOpen(false);
  }

  async function applyAvatarAdjust() {
    if (!avatarUrl) {
      setFeedbackMessage("Selecione uma imagem para ajustar.");
      return;
    }

    setIsApplyingAvatarAdjust(true);
    setFeedbackMessage("");

    try {
      const adjustedAvatarUrl = await renderAdjustedAvatar(avatarUrl, avatarAdjustState);
      setAvatarUrl(adjustedAvatarUrl);
      setIsAvatarAdjustOpen(false);
      setFeedbackMessage("Imagem ajustada com sucesso.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Nao foi possivel ajustar a imagem.";
      setFeedbackMessage(message);
    } finally {
      setIsApplyingAvatarAdjust(false);
    }
  }

  function openBackgroundContextMenu(event: ReactMouseEvent<HTMLElement>) {
    event.preventDefault();
    setBackgroundMenuPosition({ x: event.clientX, y: event.clientY });
    setIsBackgroundMenuOpen(true);
    setIsAvatarMenuOpen(false);
  }

  function openBackgroundPicker(type: BackgroundPickerType) {
    if (type === "banner") {
      backgroundBannerInputRef.current?.click();
    }

    if (type === "color") {
      backgroundColorInputRef.current?.click();
    }

    setIsBackgroundMenuOpen(false);
  }

  function setBackgroundFromFile(file: File, type: BackgroundMediaType) {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        setBackgroundMedia({ src: reader.result, type });
      }
    };

    reader.onerror = () => {
      setFeedbackMessage("Falha ao carregar o fundo.");
    };

    reader.readAsDataURL(file);
  }

  function handleBackgroundBannerChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    let bannerType: BackgroundMediaType = "image";

    if (file.type.startsWith("video/")) {
      bannerType = "video";
    } else if (file.type === "image/gif") {
      bannerType = "gif";
    }

    setBackgroundFromFile(file, bannerType);
    event.target.value = "";
  }

  function handleBackgroundColorChange(event: ChangeEvent<HTMLInputElement>) {
    const colorValue = event.target.value;

    if (!colorValue) {
      return;
    }

    setBackgroundMedia({
      src: colorValue,
      type: "color",
    });
  }

  useEffect(() => {
    if (!isAvatarMenuOpen) {
      return;
    }

    function handleClickOutside(event: MouseEvent) {
      if (!avatarMenuContainerRef.current) {
        return;
      }

      const target = event.target as Node;
      if (!avatarMenuContainerRef.current.contains(target)) {
        setIsAvatarMenuOpen(false);
      }
    }

    function closeWithEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsAvatarMenuOpen(false);
      }
    }

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", closeWithEscape);

    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", closeWithEscape);
    };
  }, [isAvatarMenuOpen]);

  useEffect(() => {
    if (!isBackgroundMenuOpen) {
      return;
    }

    function handleClickOutside(event: MouseEvent) {
      if (!backgroundMenuRef.current) {
        return;
      }

      const target = event.target as Node;
      if (!backgroundMenuRef.current.contains(target)) {
        setIsBackgroundMenuOpen(false);
      }
    }

    function closeWithEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsBackgroundMenuOpen(false);
      }
    }

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", closeWithEscape);

    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", closeWithEscape);
    };
  }, [isBackgroundMenuOpen]);

  useEffect(() => {
    if (!isAvatarAdjustOpen) {
      return;
    }

    function closeAdjustWithEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsAvatarAdjustOpen(false);
      }
    }

    window.addEventListener("keydown", closeAdjustWithEscape);

    return () => {
      window.removeEventListener("keydown", closeAdjustWithEscape);
    };
  }, [isAvatarAdjustOpen]);

  useEffect(() => {
    let isCancelled = false;

    async function loadProfileFromSupabase() {
      if (!loggedUser?.id) {
        return;
      }

      try {
        const profileFromSupabase = await getLoggedUserProfileById(loggedUser.id);

        if (!profileFromSupabase || isCancelled) {
          return;
        }

        setLoggedUserState(profileFromSupabase);
        setUserName(profileFromSupabase.userName);
        setBio(profileFromSupabase.bio);
        setAvatarUrl(profileFromSupabase.avatarUrl);
        setBackgroundMedia(getBackgroundFromUser(profileFromSupabase));
        setLoggedUser(profileFromSupabase);
      } catch {
        // Keep local fallback values if Supabase fetch fails.
      }
    }

    loadProfileFromSupabase();

    return () => {
      isCancelled = true;
    };
  }, [loggedUser?.id]);

  useEffect(() => {
    if (!loggedUser?.id) {
      setStoryIndicatorsCount(0);
      return;
    }

    const loggedUserId = loggedUser.id;
    let isCancelled = false;

    async function syncStoryIndicators() {
      try {
        const activeStories = await listActiveStoriesByProfile(loggedUserId);

        if (!isCancelled) {
          setStoryIndicatorsCount(activeStories.length);
        }
      } catch {
        if (!isCancelled) {
          setStoryIndicatorsCount(0);
        }
      }
    }

    void syncStoryIndicators();

    const syncInterval = window.setInterval(() => {
      void syncStoryIndicators();
    }, 3000);

    return () => {
      isCancelled = true;
      window.clearInterval(syncInterval);
    };
  }, [loggedUser?.id]);

  return (
    <main
      className="view-profile-page edit-profile-page"
      onContextMenu={openBackgroundContextMenu}
    >
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      {backgroundMedia && !isAnimatedBackgroundPaused ? (
        <div aria-hidden="true" className="edit-profile-background-layer">
          {backgroundMedia.type === "video" ? (
            <video
              autoPlay
              className="edit-profile-background-video"
              loop
              muted
              playsInline
              src={backgroundMedia.src}
            />
          ) : backgroundMedia.type === "color" ? (
            <div
              className="edit-profile-background-color"
              style={{ backgroundColor: backgroundMedia.src }}
            />
          ) : (
            <img
              alt=""
              className="edit-profile-background-image"
              src={backgroundMedia.src}
            />
          )}
        </div>
      ) : null}
      <input
        accept="image/*,video/*"
        className="edit-profile-bg-file-input"
        onChange={handleBackgroundBannerChange}
        ref={backgroundBannerInputRef}
        type="file"
      />
      <input
        className="edit-profile-bg-file-input"
        onChange={handleBackgroundColorChange}
        ref={backgroundColorInputRef}
        type="color"
        value={backgroundMedia?.type === "color" ? backgroundMedia.src : "#020202"}
      />
      <div className="edit-profile-content">
        <section className="ListRecentlyActivies">
          <div className="ChatCurrentStoryUser">
            {Array.from({ length: storyIndicatorsCount }).map((_, index) => (
              <span
                className="ChatCurrentStoryIndicator"
                key={`edit-profile-story-indicator-${index}`}
              />
            ))}
          </div>
          <div
            className="edit-profile-avatar-menu-wrap"
            ref={avatarMenuContainerRef}
          >
            <RouteButton
              className="edit-profile-avatar-button"
              onContextMenu={openAvatarContextMenu}
              onClick={() => setIsAvatarMenuOpen((currentState) => !currentState)}
              type="button"
            >
              {avatarUrl ? (
                <img
                  alt={`Avatar de @${userName || loggedUser.userName}`}
                  className="profile-avatar edit-profile-avatar-image"
                  src={avatarUrl}
                />
              ) : (
                <div className="profile-avatar" />
              )}
            </RouteButton>

            {isAvatarMenuOpen ? (
              <div className="edit-profile-avatar-menu">
                <RouteButton
                  className="edit-profile-avatar-menu-action"
                  onClick={openAvatarUrlPrompt}
                  type="button"
                >
                  Usar URL
                </RouteButton>
                <RouteButton
                  className="edit-profile-avatar-menu-action"
                  onClick={openAvatarFileExplorer}
                  type="button"
                >
                  Abrir explorador de arquivo
                </RouteButton>
                <RouteButton
                  className="edit-profile-avatar-menu-action"
                  onClick={openAvatarAdjustMenu}
                  type="button"
                >
                  Ajustar imagem
                </RouteButton>
              </div>
            ) : null}
          </div>
          <input
            accept="image/*"
            className="edit-profile-file-input"
            onChange={handleAvatarFileChange}
            ref={avatarFileInputRef}
            type="file"
          />
          <div className="Profile-viewDados">
            <p className="profileBio">{bio || "Sem bio."}</p>
          </div>

          <form className="edit-profile-form" onSubmit={handleSaveProfile}>
            <input
              className="list-chats-search-input edit-profile-input"
              name="userName"
              onChange={(event) => setUserName(event.target.value)}
              placeholder="Nome de usuario"
              type="text"
              value={userName}
            />
            <input
              className="list-chats-search-input edit-profile-input"
              name="bio"
              onChange={(event) => setBio(event.target.value)}
              placeholder="Bio"
              type="text"
              value={bio}
            />
            <RouteButton
              className="edit-profile-submit-button"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? "Salvando..." : "Salvar alteracoes"}
            </RouteButton>
          </form>

          {feedbackMessage ? (
            <p
              className={`edit-profile-feedback${
                feedbackMessage.includes("sucesso")
                  ? " edit-profile-feedback--success"
                  : " edit-profile-feedback--error"
              }`}
            >
              {feedbackMessage}
            </p>
          ) : null}
        </section>
      </div>

      {isBackgroundMenuOpen ? (
        <div
          className="edit-profile-background-menu"
          ref={backgroundMenuRef}
          style={{
            left: `${backgroundMenuPosition.x}px`,
            top: `${backgroundMenuPosition.y}px`,
          }}
        >
          <RouteButton
            className="edit-profile-background-menu-action"
            onClick={() => openBackgroundPicker("banner")}
            type="button"
          >
            Alterar banner
          </RouteButton>
          <RouteButton
            className="edit-profile-background-menu-action"
            onClick={() => openBackgroundPicker("color")}
            type="button"
          >
            Alterar para cor
          </RouteButton>
        </div>
      ) : null}

      {isAvatarAdjustOpen ? (
        <div
          className="edit-profile-adjust-overlay"
          onClick={() => setIsAvatarAdjustOpen(false)}
          role="dialog"
        >
          <div
            className="edit-profile-adjust-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <strong className="edit-profile-adjust-title">Ajustar imagem</strong>

            <div className="edit-profile-adjust-preview">
              {avatarUrl ? (
                <img
                  alt="Preview do ajuste da imagem"
                  className="edit-profile-adjust-preview-image"
                  src={avatarUrl}
                  style={{
                    transform: `translate(${avatarAdjustState.offsetX}px, ${avatarAdjustState.offsetY}px) scale(${avatarAdjustState.zoom})`,
                  }}
                />
              ) : null}
            </div>

            <label className="edit-profile-adjust-label">
              Zoom
              <input
                className="edit-profile-adjust-slider"
                max={3}
                min={1}
                onChange={(event) =>
                  setAvatarAdjustState((currentState) =>
                    updateAdjustState(currentState, "zoom", toNumber(event.target.value)),
                  )
                }
                step={0.01}
                type="range"
                value={avatarAdjustState.zoom}
              />
            </label>

            <label className="edit-profile-adjust-label">
              Posicao X
              <input
                className="edit-profile-adjust-slider"
                max={180}
                min={-180}
                onChange={(event) =>
                  setAvatarAdjustState((currentState) =>
                    updateAdjustState(
                      currentState,
                      "offsetX",
                      toNumber(event.target.value),
                    ),
                  )
                }
                step={1}
                type="range"
                value={avatarAdjustState.offsetX}
              />
            </label>

            <label className="edit-profile-adjust-label">
              Posicao Y
              <input
                className="edit-profile-adjust-slider"
                max={180}
                min={-180}
                onChange={(event) =>
                  setAvatarAdjustState((currentState) =>
                    updateAdjustState(
                      currentState,
                      "offsetY",
                      toNumber(event.target.value),
                    ),
                  )
                }
                step={1}
                type="range"
                value={avatarAdjustState.offsetY}
              />
            </label>

            <div className="edit-profile-adjust-actions">
              <RouteButton
                className="edit-profile-adjust-cancel"
                onClick={() => setIsAvatarAdjustOpen(false)}
                type="button"
              >
                Cancelar
              </RouteButton>
              <RouteButton
                className="edit-profile-adjust-apply"
                disabled={isApplyingAvatarAdjust}
                onClick={applyAvatarAdjust}
                type="button"
              >
                {isApplyingAvatarAdjust ? "Aplicando..." : "Aplicar ajuste"}
              </RouteButton>
            </div>

            {avatarUrl && avatarUrl.startsWith("http") ? (
              <p className="edit-profile-adjust-tip">
                Se falhar com URL externa, use imagem local no explorador.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </main>
  );
}



