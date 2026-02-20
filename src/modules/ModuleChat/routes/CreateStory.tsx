import { type ChangeEvent, type DragEvent, type FormEvent, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { EdgeBackButton } from "../components/layout/EdgeBackButton";
import { ImageEditorModal } from "../components/media/ImageEditorModal";
import { RouteButton } from "../components/buttons/RouteButton";
import { getLoggedUser } from "../auth/loggedUser";
import { createProfileStory, type StoryMediaType } from "../auth/storyService";
import { usePauseAnimatedMedia } from "../hooks/usePauseAnimatedMedia";
import "./CreateStory.css";

type StoryMediaDraft = {
  sourceUrl: string;
  type: Exclude<StoryMediaType, "text">;
} | null;

type StoryQueueItem = {
  backgroundColor?: string;
  id: string;
  mediaType: StoryMediaType;
  mediaUrl?: string;
  previewLabel: string;
  textOverlay?: string;
};

function getStoryMediaTypeFromMimeType(mimeType: string) {
  const normalizedType = mimeType.toLowerCase();

  if (normalizedType.includes("gif")) {
    return "gif" as const;
  }

  if (normalizedType.startsWith("video/")) {
    return "video" as const;
  }

  if (normalizedType.startsWith("image/")) {
    return "image" as const;
  }

  return null;
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("Arquivo invalido para story."));
    };

    reader.onerror = () => {
      reject(new Error("Nao foi possivel ler o arquivo de story."));
    };

    reader.readAsDataURL(file);
  });
}

export function CreateStory() {
  const navigate = useNavigate();
  const loggedUser = useMemo(() => getLoggedUser(), []);
  const loggedUserId = loggedUser?.id ?? null;
  const isPauseAnimatedMediaEnabled = usePauseAnimatedMedia();
  const storyFileInputRef = useRef<HTMLInputElement | null>(null);

  const [mediaDraft, setMediaDraft] = useState<StoryMediaDraft>(null);
  const [isTextMode, setIsTextMode] = useState(false);
  const [textStoryBackgroundColor, setTextStoryBackgroundColor] = useState("#101010");
  const [storyCaption, setStoryCaption] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);
  const [isImageEditorOpen, setIsImageEditorOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [storyQueue, setStoryQueue] = useState<StoryQueueItem[]>([]);
  const [draggedQueueItemIndex, setDraggedQueueItemIndex] = useState<number | null>(null);

  if (!loggedUserId) {
    return <Navigate replace to="/login" />;
  }

  function openMediaExplorer() {
    storyFileInputRef.current?.click();
  }

  async function handleStoryFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);

    if (selectedFiles.length === 0) {
      return;
    }

    try {
      const nextQueueItems: StoryQueueItem[] = [];

      for (const selectedFile of selectedFiles) {
        const mediaType = getStoryMediaTypeFromMimeType(selectedFile.type);

        if (!mediaType) {
          continue;
        }

        const dataUrl = await readFileAsDataUrl(selectedFile);
        nextQueueItems.push({
          id:
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          mediaType,
          mediaUrl: dataUrl,
          previewLabel: selectedFile.name || `story-${nextQueueItems.length + 1}`,
          textOverlay: "",
        });
      }

      if (nextQueueItems.length === 0) {
        setFeedbackMessage("Formato invalido. Use imagem, gif ou video.");
        event.target.value = "";
        return;
      }

      setStoryQueue((currentQueue) => [...currentQueue, ...nextQueueItems]);
      const firstAddedItem = nextQueueItems[0];
      setMediaDraft({
        sourceUrl: firstAddedItem.mediaUrl ?? "",
        type: firstAddedItem.mediaType as Exclude<StoryMediaType, "text">,
      });
      setIsTextMode(false);
      setFeedbackMessage(`${nextQueueItems.length} story(s) adicionado(s) na fila.`);
    } catch (error) {
      setFeedbackMessage(
        error instanceof Error ? error.message : "Falha ao carregar arquivo de story.",
      );
    } finally {
      event.target.value = "";
    }
  }

  function activateTextMode() {
    setIsTextMode(true);
    setMediaDraft(null);
    setFeedbackMessage("");
  }

  function activateMediaMode() {
    setIsTextMode(false);
    setFeedbackMessage("");
  }

  function openImageEditor() {
    if (!mediaDraft || mediaDraft.type !== "image") {
      return;
    }

    setIsImageEditorOpen(true);
  }

  function closeImageEditor() {
    setIsImageEditorOpen(false);
  }

  function handleApplyEditedStoryImage(blob: Blob) {
    const reader = new FileReader();

    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";

      if (!result) {
        setFeedbackMessage("Nao foi possivel aplicar a edicao da imagem.");
        return;
      }

      setMediaDraft((currentDraft) => {
        if (!currentDraft || currentDraft.type !== "image") {
          return currentDraft;
        }

        return {
          ...currentDraft,
          sourceUrl: result,
        };
      });
      setIsImageEditorOpen(false);
    };

    reader.onerror = () => {
      setFeedbackMessage("Nao foi possivel aplicar a edicao da imagem.");
    };

    reader.readAsDataURL(blob);
  }

  function getCurrentDraftAsQueueItem(): StoryQueueItem | null {
    const normalizedCaption = storyCaption.trim();

    if (isTextMode) {
      if (!normalizedCaption) {
        return null;
      }

      return {
        backgroundColor: textStoryBackgroundColor,
        id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        mediaType: "text",
        previewLabel: "Texto",
        textOverlay: normalizedCaption,
      };
    }

    if (!mediaDraft) {
      return null;
    }

    return {
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      mediaType: mediaDraft.type,
      mediaUrl: mediaDraft.sourceUrl,
      previewLabel: mediaDraft.type === "video" ? "Video" : mediaDraft.type === "gif" ? "GIF" : "Imagem",
      textOverlay: normalizedCaption,
    };
  }

  function addCurrentDraftToQueue() {
    const draftItem = getCurrentDraftAsQueueItem();

    if (!draftItem) {
      setFeedbackMessage("Monte um story valido antes de adicionar na fila.");
      return;
    }

    setStoryQueue((currentQueue) => [...currentQueue, draftItem]);
    setMediaDraft(null);
    setStoryCaption("");
    setFeedbackMessage("Story adicionado na fila.");
  }

  function removeQueueItem(queueItemId: string) {
    setStoryQueue((currentQueue) => currentQueue.filter((item) => item.id !== queueItemId));
  }

  function moveQueueItem(fromIndex: number, toIndex: number) {
    setStoryQueue((currentQueue) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= currentQueue.length ||
        toIndex >= currentQueue.length ||
        fromIndex === toIndex
      ) {
        return currentQueue;
      }

      const nextQueue = [...currentQueue];
      const [movedItem] = nextQueue.splice(fromIndex, 1);
      nextQueue.splice(toIndex, 0, movedItem);
      return nextQueue;
    });
  }

  function handleQueueDragStart(index: number, event: DragEvent<HTMLElement>) {
    setDraggedQueueItemIndex(index);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.dropEffect = "move";
    event.dataTransfer.setData("text/plain", String(index));
  }

  function handleQueueDragEnd() {
    setDraggedQueueItemIndex(null);
  }

  function handleQueueListDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";

    if (draggedQueueItemIndex === null) {
      return;
    }

    const eventTarget = event.target;

    if (!(eventTarget instanceof HTMLElement)) {
      return;
    }

    const queueItemElement = eventTarget.closest("[data-queue-index]");

    if (!(queueItemElement instanceof HTMLElement)) {
      return;
    }

    const targetIndexRaw = queueItemElement.dataset.queueIndex;
    const targetIndex = Number.parseInt(targetIndexRaw ?? "", 10);

    if (!Number.isFinite(targetIndex)) {
      return;
    }

    if (targetIndex !== draggedQueueItemIndex) {
      moveQueueItem(draggedQueueItemIndex, targetIndex);
      setDraggedQueueItemIndex(targetIndex);
    }
  }

  async function publishStory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isPublishing) {
      return;
    }
    if (!loggedUserId) {
      return;
    }
    const activeLoggedUserId = loggedUserId;

    const currentDraft = getCurrentDraftAsQueueItem();
    const publishQueue = [...storyQueue];

    if (currentDraft) {
      const isDuplicatedDraft = publishQueue.some((queuedStory) => {
        return (
          queuedStory.mediaType === currentDraft.mediaType &&
          (queuedStory.mediaUrl ?? "") === (currentDraft.mediaUrl ?? "") &&
          (queuedStory.textOverlay ?? "") === (currentDraft.textOverlay ?? "") &&
          (queuedStory.backgroundColor ?? "") === (currentDraft.backgroundColor ?? "")
        );
      });

      if (!isDuplicatedDraft) {
        publishQueue.push(currentDraft);
      }
    }

    if (publishQueue.length === 0) {
      setFeedbackMessage("Adicione pelo menos 1 story na fila.");
      return;
    }

    setIsPublishing(true);
    setFeedbackMessage("");

    try {
      for (const queueItem of publishQueue) {
        if (queueItem.mediaType === "text") {
          await createProfileStory({
            backgroundColor: queueItem.backgroundColor ?? "#101010",
            mediaType: "text",
            profileId: activeLoggedUserId,
            textOverlay: queueItem.textOverlay ?? "",
          });
          continue;
        }

        await createProfileStory({
          mediaType: queueItem.mediaType,
          mediaUrl: queueItem.mediaUrl ?? "",
          profileId: activeLoggedUserId,
          textOverlay: queueItem.textOverlay ?? "",
        });
      }

      setStoryQueue([]);
      setMediaDraft(null);
      setStoryCaption("");
      navigate("/");
    } catch (error) {
      setFeedbackMessage(
        error instanceof Error ? error.message : "Nao foi possivel publicar o story.",
      );
    } finally {
      setIsPublishing(false);
    }
  }

  return (
    <main className="create-story-page">
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/" />
      <form className="create-story-form" onSubmit={publishStory}>
        <section
          className="create-story-preview"
          style={isTextMode ? { backgroundColor: textStoryBackgroundColor } : undefined}
        >
          {mediaDraft?.type === "video" && !isPauseAnimatedMediaEnabled ? (
            <video
              autoPlay
              className="create-story-preview-media"
              loop
              muted
              playsInline
              src={mediaDraft.sourceUrl}
            />
          ) : null}
          {mediaDraft &&
          mediaDraft.type !== "video" &&
          !(isPauseAnimatedMediaEnabled && mediaDraft.type === "gif") ? (
            <img
              alt="Pre-visualizacao do story"
              className="create-story-preview-media"
              src={mediaDraft.sourceUrl}
            />
          ) : null}
          {mediaDraft?.type === "image" ? (
            <RouteButton className="create-story-edit-media-button" onClick={openImageEditor} type="button">
              Editar imagem
            </RouteButton>
          ) : null}

          {mediaDraft &&
          isPauseAnimatedMediaEnabled &&
          (mediaDraft.type === "video" || mediaDraft.type === "gif") ? (
            <div className="create-story-preview-empty">
              <strong>Video/GIF pausado</strong>
              <span>Desative a opcao nas configuracoes para visualizar.</span>
            </div>
          ) : null}

          {!mediaDraft && !isTextMode ? (
            <div className="create-story-preview-empty">
              <strong>Selecione uma midia</strong>
              <span>Imagem, gif ou video</span>
            </div>
          ) : null}

          {storyCaption.trim() ? (
            <p className="create-story-preview-caption">{storyCaption.trim()}</p>
          ) : null}
        </section>
        <ImageEditorModal
          imageUrl={mediaDraft?.type === "image" ? mediaDraft.sourceUrl : null}
          isOpen={isImageEditorOpen && mediaDraft?.type === "image"}
          onApply={(blob) => {
            handleApplyEditedStoryImage(blob);
          }}
          onClose={closeImageEditor}
        />

        <section className="create-story-actions">
          <div className="create-story-mode-switch">
            <RouteButton
              className={`create-story-mode-button${!isTextMode ? " create-story-mode-button--active" : ""}`}
              onClick={activateMediaMode}
              type="button"
            >
              Midia
            </RouteButton>
            <RouteButton
              className={`create-story-mode-button${isTextMode ? " create-story-mode-button--active" : ""}`}
              onClick={activateTextMode}
              type="button"
            >
              Texto
            </RouteButton>
          </div>

          {!isTextMode ? (
            <RouteButton
              className="create-story-media-button"
              onClick={openMediaExplorer}
              type="button"
            >
              Escolher arquivo(s)
            </RouteButton>
          ) : (
            <label className="create-story-color-control">
              Cor do fundo
              <input
                className="create-story-color-input"
                name="storyBackgroundColor"
                onChange={(event) => setTextStoryBackgroundColor(event.target.value)}
                type="color"
                value={textStoryBackgroundColor}
              />
            </label>
          )}

          <input
            accept="image/*,video/*,.gif"
            className="create-story-file-input-hidden"
            name="storyFiles"
            onChange={handleStoryFileChange}
            multiple
            ref={storyFileInputRef}
            type="file"
          />

          <input
            className="create-story-caption-input"
            maxLength={220}
            name="storyCaption"
            onChange={(event) => setStoryCaption(event.target.value)}
            placeholder={isTextMode ? "Digite o texto do story..." : "Legenda opcional..."}
            type="text"
            value={storyCaption}
          />

          <RouteButton className="create-story-queue-add-button" onClick={addCurrentDraftToQueue} type="button">
            Adicionar story na fila
          </RouteButton>

          {storyQueue.length > 0 ? (
            <section className="create-story-queue">
              <p className="create-story-queue-title">Fila de publicacao</p>
              <div className="create-story-queue-list" onDragOver={handleQueueListDragOver}>
                {storyQueue.map((queueItem, index) => (
                  <div
                    className={`create-story-queue-item${
                      draggedQueueItemIndex === index ? " create-story-queue-item--dragging" : ""
                    }`}
                    data-queue-index={index}
                    key={queueItem.id}
                  >
                    <span
                      className="create-story-queue-item-handle"
                      draggable
                      onDragEnd={handleQueueDragEnd}
                      onDragStart={(event) => handleQueueDragStart(index, event)}
                      role="button"
                      tabIndex={0}
                    >
                      ::
                    </span>
                    <span className="create-story-queue-item-label">
                      {index + 1}. {queueItem.previewLabel}
                    </span>
                    <div className="create-story-queue-item-actions">
                      <RouteButton
                        className="create-story-queue-item-move"
                        disabled={index === 0}
                        onClick={() => moveQueueItem(index, index - 1)}
                        type="button"
                      >
                        ↑
                      </RouteButton>
                      <RouteButton
                        className="create-story-queue-item-move"
                        disabled={index === storyQueue.length - 1}
                        onClick={() => moveQueueItem(index, index + 1)}
                        type="button"
                      >
                        ↓
                      </RouteButton>
                    </div>
                    <RouteButton
                      className="create-story-queue-item-remove"
                      onClick={() => removeQueueItem(queueItem.id)}
                      type="button"
                    >
                      Remover
                    </RouteButton>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {feedbackMessage ? <p className="create-story-feedback">{feedbackMessage}</p> : null}

          <RouteButton className="create-story-publish-button" disabled={isPublishing} type="submit">
            {isPublishing ? "Publicando..." : "Publicar stories"}
          </RouteButton>
        </section>
      </form>
    </main>
  );
}



