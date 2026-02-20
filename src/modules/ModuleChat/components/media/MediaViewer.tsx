import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { IoClose } from "react-icons/io5";
import { MdFilterList, MdImage, MdVideoLibrary } from "react-icons/md";
import type { DirectMessageMediaType } from "../../auth/directMessageService";
import "./MediaViewer.css";

type MediaFilter = "all" | "images" | "videos";

type MediaItem = {
  id: string;
  type: "image" | "video";
  url: string;
  messageId: string;
  timestamp: number;
};

type DirectMessage = {
  id: string;
  mediaType: DirectMessageMediaType | null;
  mediaUrl: string | null;
  replyToMessageIds: string[];
  side: "left" | "right";
  text: string;
  timestamp: number;
};

type MediaViewerProps = {
  messages: DirectMessage[];
  isOpen: boolean;
  onClose: () => void;
};

export function MediaViewer({ messages, isOpen, onClose }: MediaViewerProps) {
  const [filter, setFilter] = useState<MediaFilter>("all");
  const [selectedMediaIndex, setSelectedMediaIndex] = useState<number | null>(null);
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  const mediaItems = useMemo(() => {
    const items: MediaItem[] = [];

    messages.forEach((message) => {
      if (message.mediaUrl && message.mediaType) {
        const mediaType = message.mediaType.startsWith("video/") || message.mediaType === "video" ? "video" : "image";

        items.push({
          id: `${message.id}-${message.mediaType}`,
          type: mediaType,
          url: message.mediaUrl,
          messageId: message.id,
          timestamp: message.timestamp,
        });
      }
    });

    return items.sort((a, b) => b.timestamp - a.timestamp);
  }, [messages]);

  const filteredMediaItems = useMemo(() => {
    if (filter === "all") return mediaItems;
    if (filter === "images") return mediaItems.filter(item => item.type === "image");
    if (filter === "videos") return mediaItems.filter(item => item.type === "video");
    return mediaItems;
  }, [mediaItems, filter]);

  const selectedMedia = useMemo(() => {
    if (selectedMediaIndex === null) return null;
    return filteredMediaItems[selectedMediaIndex];
  }, [selectedMediaIndex, filteredMediaItems]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedMediaIndex(null);
      setFilter("all");

      // Pausar todos os vídeos
      videoRefs.current.forEach((video) => {
        video.pause();
      });
    }
  }, [isOpen]);

  function handleFilterChange(event: ChangeEvent<HTMLSelectElement>) {
    setFilter(event.target.value as MediaFilter);
    setSelectedMediaIndex(null);
  }

  function handleMediaItemClick(index: number) {
    setSelectedMediaIndex(index);
  }

  function handlePreviousMedia() {
    if (selectedMediaIndex !== null && selectedMediaIndex > 0) {
      setSelectedMediaIndex(selectedMediaIndex - 1);
    }
  }

  function handleNextMedia() {
    if (selectedMediaIndex !== null && selectedMediaIndex < filteredMediaItems.length - 1) {
      setSelectedMediaIndex(selectedMediaIndex + 1);
    }
  }

  function handleVideoRef(video: HTMLVideoElement | null, mediaId: string) {
    if (video) {
      videoRefs.current.set(mediaId, video);
    } else {
      videoRefs.current.delete(mediaId);
    }
  }

  function getFilterIcon() {
    switch (filter) {
      case "images":
        return <MdImage />;
      case "videos":
        return <MdVideoLibrary />;
      default:
        return <MdFilterList />;
    }
  }

  function getFilterLabel() {
    switch (filter) {
      case "images":
        return "Fotos";
      case "videos":
        return "Vídeos";
      default:
        return "Todas";
    }
  }

  if (!isOpen) return null;

  return (
    <div className="media-viewer-overlay" onClick={onClose}>
      <div className="media-viewer-container" onClick={(event) => event.stopPropagation()}>
        {/* Header */}
        <div className="media-viewer-header">
          <h2 className="media-viewer-title">Mídias Compartilhadas</h2>

          <div className="media-viewer-controls">
            <div className="media-filter">
              <MdFilterList className="media-filter-icon" />
              <select
                className="media-filter-select"
                onChange={handleFilterChange}
                value={filter}
              >
                <option value="all">Todas ({mediaItems.length})</option>
                <option value="images">Fotos ({mediaItems.filter(item => item.type === "image").length})</option>
                <option value="videos">Vídeos ({mediaItems.filter(item => item.type === "video").length})</option>
              </select>
            </div>

            <button
              className="media-viewer-close-button"
              onClick={onClose}
              type="button"
            >
              <IoClose />
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="media-viewer-content">
          {/* Media Grid */}
          <div className="media-grid">
            {filteredMediaItems.map((media, index) => (
              <div
                className={`media-item ${selectedMediaIndex === index ? "media-item--selected" : ""}`}
                key={media.id}
                onClick={() => handleMediaItemClick(index)}
              >
                {media.type === "image" ? (
                  <img
                    alt="Mídia compartilhada"
                    className="media-thumbnail"
                    src={media.url}
                    loading="lazy"
                  />
                ) : (
                  <div className="video-thumbnail-container">
                    <video
                      className="media-thumbnail video-thumbnail"
                      muted
                      ref={(video) => handleVideoRef(video, media.id)}
                    >
                      <source src={media.url} type={media.url.includes("mp4") ? "video/mp4" : "video/webm"} />
                    </video>
                    <div className="video-play-overlay">
                      <MdVideoLibrary className="video-play-icon" />
                    </div>
                  </div>
                )}

                <div className="media-item-info">
                  <span className="media-type-label">
                    {media.type === "image" ? "Foto" : "Vídeo"}
                  </span>
                  <span className="media-date">
                    {new Date(media.timestamp).toLocaleDateString("pt-BR")}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Media Preview */}
          {selectedMedia && (
            <div className="media-preview">
              <div className="media-preview-header">
                <h3 className="media-preview-title">
                  {selectedMedia.type === "image" ? "Foto" : "Vídeo"} - {(selectedMediaIndex ?? 0) + 1} de {filteredMediaItems.length}
                </h3>

                <div className="media-preview-controls">
                  <button
                    className="media-preview-nav-button"
                    disabled={selectedMediaIndex === 0}
                    onClick={handlePreviousMedia}
                    type="button"
                  >
                    ←
                  </button>

                  <button
                    className="media-preview-nav-button"
                    disabled={selectedMediaIndex === filteredMediaItems.length - 1}
                    onClick={handleNextMedia}
                    type="button"
                  >
                    →
                  </button>
                </div>
              </div>

              <div className="media-preview-content">
                {selectedMedia.type === "image" ? (
                  <img
                    alt="Visualização de mídia"
                    className="media-preview-image"
                    src={selectedMedia.url}
                  />
                ) : (
                  <video
                    className="media-preview-video"
                    controls
                    ref={(video) => handleVideoRef(video, selectedMedia.id)}
                  >
                    <source src={selectedMedia.url} type={selectedMedia.url.includes("mp4") ? "video/mp4" : "video/webm"} />
                  </video>
                )}
              </div>

              <div className="media-preview-footer">
                <p className="media-preview-date">
                  {new Date(selectedMedia.timestamp).toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                  })}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Empty State */}
        {filteredMediaItems.length === 0 && (
          <div className="media-viewer-empty">
            <div className="media-viewer-empty-icon">
              {getFilterIcon()}
            </div>
            <h3 className="media-viewer-empty-title">
              Nenhuma mídia encontrada
            </h3>
            <p className="media-viewer-empty-description">
              {filter === "all"
                ? "Nenhuma mídia foi compartilhada nesta conversa ainda."
                : `Nenhuma ${getFilterLabel().toLowerCase()} foi compartilhada nesta conversa ainda.`
              }
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

