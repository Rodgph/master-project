import express from "express";
import cors from "cors";
import { mediaRouter } from "./routes/media.js";
import { storiesRouter } from "./routes/stories.js";
import openaiRouter from "./routes/openai.js";

const app = express();
const PORT = Number(process.env.PORT || 8787);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "module-chat-api" });
});

app.use("/media", mediaRouter);
app.use("/stories", storiesRouter);
app.use("/api/openai", openaiRouter);

app.use((err, _req, res, _next) => {
  const message = err instanceof Error ? err.message : "Internal error";
  res.status(500).json({ error: message });
});

app.listen(PORT, () => {
  console.log(`[api] listening on http://localhost:${PORT}`);
});
