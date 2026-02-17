import { useEffect, useRef, useState } from "react";
import "./ImageEditorModal.css";

type Point = { x: number; y: number };
type CropRect = { x: number; y: number; width: number; height: number };
type TextItem = {
  color: string;
  id: string;
  size: number;
  text: string;
  x: number;
  y: number;
};

type ImageEditorModalProps = {
  imageUrl: string | null;
  isOpen: boolean;
  onApply: (blob: Blob, sendAfterApply: boolean) => void;
  onClose: () => void;
};

function getCanvasPoint(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

export function ImageEditorModal({ imageUrl, isOpen, onApply, onClose }: ImageEditorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const cropStartRef = useRef<Point | null>(null);
  const [lineColor, setLineColor] = useState("#00ff66");
  const [lineWidth, setLineWidth] = useState(4);
  const [textColor, setTextColor] = useState("#ffffff");
  const [textValue, setTextValue] = useState("");
  const [textSize, setTextSize] = useState(26);
  const [isCropMode, setIsCropMode] = useState(false);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const [textItems, setTextItems] = useState<TextItem[]>([]);
  const [canvasRenderVersion, setCanvasRenderVersion] = useState(0);
  const draggingTextIdRef = useRef<string | null>(null);
  const draggingTextOffsetRef = useRef<Point | null>(null);

  useEffect(() => {
    if (!isOpen || !imageUrl) {
      return;
    }

    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    let isCancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = imageUrl;

    image.onload = () => {
      if (isCancelled) {
        return;
      }

      const context = canvas.getContext("2d");

      if (!context) {
        return;
      }

      const maxDimension = 1280;
      const scale = Math.min(maxDimension / image.naturalWidth, maxDimension / image.naturalHeight, 1);
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.width = width;
      canvas.height = height;
      contextRef.current = context;
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      setCropRect(null);
      setIsCropMode(false);
      setTextItems([]);
      setCanvasRenderVersion((value) => value + 1);
    };

    return () => {
      isCancelled = true;
    };
  }, [imageUrl, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const canvas = canvasRef.current;

    if (!canvas || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(() => {
      setCanvasRenderVersion((value) => value + 1);
    });
    observer.observe(canvas);

    return () => {
      observer.disconnect();
    };
  }, [isOpen]);

  function getRenderScale() {
    const canvas = canvasRef.current;

    if (!canvas || canvas.width <= 0 || canvas.height <= 0) {
      return {
        scaleX: 1,
        scaleY: 1,
      };
    }

    return {
      scaleX: canvas.clientWidth / canvas.width,
      scaleY: canvas.clientHeight / canvas.height,
    };
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const context = contextRef.current;

    if (!canvas || !context) {
      return;
    }

    const point = getCanvasPoint(canvas, event.clientX, event.clientY);
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);

    if (isCropMode) {
      cropStartRef.current = point;
      setCropRect({ x: point.x, y: point.y, width: 0, height: 0 });
      return;
    }

    drawingRef.current = true;
    lastPointRef.current = point;
    context.strokeStyle = lineColor;
    context.lineWidth = lineWidth;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const context = contextRef.current;

    if (!canvas || !context) {
      return;
    }

    const point = getCanvasPoint(canvas, event.clientX, event.clientY);

    if (isCropMode && cropStartRef.current) {
      const start = cropStartRef.current;
      const nextRect: CropRect = {
        height: Math.abs(point.y - start.y),
        width: Math.abs(point.x - start.x),
        x: Math.min(start.x, point.x),
        y: Math.min(start.y, point.y),
      };
      setCropRect(nextRect);
      return;
    }

    if (!drawingRef.current || !lastPointRef.current) {
      return;
    }

    event.preventDefault();
    context.strokeStyle = lineColor;
    context.lineWidth = lineWidth;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    lastPointRef.current = point;
  }

  function onPointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    drawingRef.current = false;
    lastPointRef.current = null;
    cropStartRef.current = null;
  }

  function buildTextItem(text: string, index: number): TextItem {
    return {
      color: textColor,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      size: textSize,
      text,
      x: 18,
      y: 48 + index * (textSize + 4),
    };
  }

  function applyTextOverlay() {
    const normalizedText = textValue.trim();

    if (!normalizedText) {
      return;
    }

    setTextItems((currentItems) => [
      ...currentItems,
      buildTextItem(normalizedText, currentItems.length),
    ]);
    setTextValue("");
  }

  function applyCrop() {
    const canvas = canvasRef.current;
    const context = contextRef.current;

    if (!canvas || !context || !cropRect || cropRect.width < 8 || cropRect.height < 8) {
      return;
    }

    const offscreen = document.createElement("canvas");
    offscreen.width = Math.round(cropRect.width);
    offscreen.height = Math.round(cropRect.height);
    const offscreenContext = offscreen.getContext("2d");

    if (!offscreenContext) {
      return;
    }

    offscreenContext.drawImage(
      canvas,
      cropRect.x,
      cropRect.y,
      cropRect.width,
      cropRect.height,
      0,
      0,
      offscreen.width,
      offscreen.height,
    );

    canvas.width = offscreen.width;
    canvas.height = offscreen.height;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(offscreen, 0, 0);
    setTextItems((currentItems) =>
      currentItems
        .filter((item) => item.x >= cropRect.x && item.y >= cropRect.y)
        .map((item) => ({
          ...item,
          x: item.x - cropRect.x,
          y: item.y - cropRect.y,
        }))
        .filter((item) => item.x <= offscreen.width && item.y <= offscreen.height),
    );
    setCropRect(null);
    setIsCropMode(false);
  }

  function handleTextPointerDown(
    event: React.PointerEvent<HTMLDivElement>,
    textItem: TextItem,
  ) {
    event.preventDefault();
    event.stopPropagation();

    if (isCropMode) {
      return;
    }

    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const point = getCanvasPoint(canvas, event.clientX, event.clientY);
    draggingTextIdRef.current = textItem.id;
    draggingTextOffsetRef.current = {
      x: point.x - textItem.x,
      y: point.y - textItem.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleTextPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const draggingTextId = draggingTextIdRef.current;
    const draggingOffset = draggingTextOffsetRef.current;
    const canvas = canvasRef.current;

    if (!draggingTextId || !draggingOffset || !canvas) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const point = getCanvasPoint(canvas, event.clientX, event.clientY);
    const nextX = Math.max(2, Math.min(canvas.width - 2, point.x - draggingOffset.x));
    const nextY = Math.max(2, Math.min(canvas.height - 2, point.y - draggingOffset.y));

    setTextItems((currentItems) =>
      currentItems.map((item) =>
        item.id === draggingTextId
          ? {
            ...item,
            x: nextX,
            y: nextY,
          }
          : item,
      ),
    );
  }

  function handleTextPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    draggingTextIdRef.current = null;
    draggingTextOffsetRef.current = null;
  }

  async function exportChanges(sendAfterApply: boolean) {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = canvas.width;
    outputCanvas.height = canvas.height;
    const outputContext = outputCanvas.getContext("2d");

    if (!outputContext) {
      return;
    }

    outputContext.drawImage(canvas, 0, 0);
    const pendingText = textValue.trim();
    const renderItems =
      pendingText.length > 0
        ? [...textItems, buildTextItem(pendingText, textItems.length)]
        : textItems;

    renderItems.forEach((item) => {
      outputContext.font = `700 ${item.size}px sans-serif`;
      outputContext.lineWidth = Math.max(2, Math.round(item.size * 0.12));
      outputContext.strokeStyle = "rgba(0, 0, 0, 0.7)";
      outputContext.strokeText(item.text, item.x, item.y);
      outputContext.fillStyle = item.color;
      outputContext.textBaseline = "alphabetic";
      outputContext.fillText(item.text, item.x, item.y);
    });

    const blob = await new Promise<Blob | null>((resolve) => {
      outputCanvas.toBlob((resultBlob) => resolve(resultBlob), "image/png", 0.92);
    });

    if (!blob) {
      return;
    }

    onApply(blob, sendAfterApply);
  }

  if (!isOpen || !imageUrl) {
    return null;
  }

  const { scaleX, scaleY } = getRenderScale();
  void canvasRenderVersion;

  return (
    <div className="image-editor-backdrop" onClick={onClose} role="presentation">
      <div
        className="image-editor-modal"
        onClick={(event) => {
          event.stopPropagation();
        }}
        role="presentation"
      >
        <div className="image-editor-header">
          <strong>Editar imagem</strong>
          <button className="image-editor-close" onClick={onClose} type="button">
            Fechar
          </button>
        </div>
        <div className="image-editor-canvas-wrap">
          <canvas
            className="image-editor-canvas"
            onPointerCancel={onPointerUp}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            ref={canvasRef}
          />
          {cropRect ? (
            <div
              className="image-editor-crop-overlay"
              style={{
                height: cropRect.height * scaleY,
                left: cropRect.x * scaleX,
                top: cropRect.y * scaleY,
                width: cropRect.width * scaleX,
              }}
            />
          ) : null}
          {textItems.map((item) => (
            <div
              className="image-editor-text-item"
              key={item.id}
              onPointerDown={(event) => handleTextPointerDown(event, item)}
              onPointerMove={handleTextPointerMove}
              onPointerUp={handleTextPointerUp}
              onPointerCancel={handleTextPointerUp}
              style={{
                color: item.color,
                fontSize: `${Math.max(10, item.size * scaleY)}px`,
                left: `${item.x * scaleX}px`,
                top: `${(item.y - item.size) * scaleY}px`,
              }}
            >
              {item.text}
            </div>
          ))}
        </div>
        <div className="image-editor-toolbar">
          <label className="image-editor-control">
            Cor
            <input onChange={(e) => setLineColor(e.target.value)} type="color" value={lineColor} />
          </label>
          <label className="image-editor-control">
            Traco
            <input
              max={24}
              min={1}
              onChange={(e) => setLineWidth(Number(e.target.value))}
              type="range"
              value={lineWidth}
            />
          </label>
          <button
            className={`image-editor-crop-toggle${isCropMode ? " is-active" : ""}`}
            onClick={() => setIsCropMode((currentState) => !currentState)}
            type="button"
          >
            Cortar
          </button>
          <button className="image-editor-crop-apply" onClick={applyCrop} type="button">
            Aplicar corte
          </button>
        </div>
        <div className="image-editor-toolbar">
          <input
            className="image-editor-text-input"
            onChange={(e) => setTextValue(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyTextOverlay();
              }
            }}
            placeholder="Texto na imagem"
            type="text"
            value={textValue}
          />
          <label className="image-editor-control">
            Cor texto
            <input onChange={(e) => setTextColor(e.target.value)} type="color" value={textColor} />
          </label>
          <label className="image-editor-control">
            Tamanho
            <input
              max={64}
              min={12}
              onChange={(e) => setTextSize(Number(e.target.value))}
              type="range"
              value={textSize}
            />
          </label>
          <button className="image-editor-text-apply" onClick={applyTextOverlay} type="button">
            Adicionar texto
          </button>
        </div>
        <div className="image-editor-actions">
          <button
            className="image-editor-apply"
            onClick={() => {
              void exportChanges(false);
            }}
            type="button"
          >
            Aplicar
          </button>
          <button
            className="image-editor-send"
            onClick={() => {
              void exportChanges(true);
            }}
            type="button"
          >
            Aplicar e enviar
          </button>
        </div>
      </div>
    </div>
  );
}
