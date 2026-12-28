# HypeCut Studio

A video highlight and editing application using the supplied dark editor reference. The studio includes a video canvas, editable properties, a multitrack timeline, an animated AI editing cursor and MP4 exports at 16:7.

## Run locally

The quickest full stack setup is Docker Compose.

```sh
docker compose up --build
```

Open http://127.0.0.1:3000. The included Kitchen Stories project is a demo made from a crop of the supplied reference image with locally synthesized narration.

The optional `.env.example` lists the model settings for Compose. Copy it to `.env` and set a key only if you want model-based suggestions.

For local development, install Node.js, Python 3.12 or newer, FFmpeg with drawtext support, and MongoDB. Start MongoDB with a local data directory, then run these commands in separate terminals.

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

```sh
cd frontend
npm ci
npm run dev
```

Local development runs processing jobs in background threads. To use the Celery worker, start Redis, set `USE_CELERY=1` and `REDIS_URL` for the API and worker, then run `celery -A worker.celery worker --loglevel=info` from the backend directory.

## Using the studio

1. Select the plus button or Uploads and paste an authorized YouTube video or Short link. Local video upload is available in the same dialog.
2. Wait for import, scene detection, speech transcription and highlight ranking. The best YouTube highlight opens automatically. Use Highlights to choose another.
3. Select a text layer or caption on the canvas or timeline. Change its font, weight, color, position, timing, outline, shadow and animation. Drag the text or its lower right handle to reposition or resize it.
4. Select AI Edit to see the editor apply a style and zoom with a visible cursor. All applied changes remain editable and can be undone.
5. Drag timeline clips to move them and drag their edges to trim. Select a clip to split, duplicate or delete it. Lift video to preserve a gap. Toggle snapping in the timeline or hold Shift while dragging. Audio can be added and adjusted independently.
6. Select a video clip to adjust scale, brightness, contrast, saturation, linked volume and fades to black. In Videos, add the source or upload another video as a picture-in-picture overlay. Overlay size, position, opacity, timing and stacking order are editable. Overlay audio is muted and can be added separately.
7. Space controls playback, S splits at the playhead, arrow keys step one frame, and Shift+arrow steps ten frames. Enter a minutes:seconds:frames timecode in the transport to seek. Cmd/Ctrl+Z undoes edits and Cmd/Ctrl+Shift+Z redoes them.
8. Select Export to render and download a 1920 × 840 MP4 at 30 fps.

YouTube imports prefer browser-compatible H.264 video up to 1080p. When conversion is needed, the studio creates a playback copy up to 1920 × 1080 and keeps the original in GridFS. Use Recent imports to reopen a running or completed analysis after a connection interruption.

Exports show progress during encoding and can continue while you edit. Text is rendered in the first pass when there are no video overlays. Set `RENDER_PRESET` to `ultrafast`, `superfast`, `veryfast` (default), `faster`, `fast` or `medium` to trade encoding time for file size. Overlays require an additional compositing pass.

## AI configuration

Whisper runs locally through faster-whisper and downloads its model on first use. Set `WHISPER_MODEL` to select another model. Set `REQUIRE_TRANSCRIPTION=1` to fail analysis if transcription is unavailable.

Without an OpenAI API key, highlight ranking uses scene changes, audio energy and transcript cues. AI Edit applies a default style preset. Set `OPENAI_API_KEY` in the backend environment to enable model based ranking and edit suggestions. Ranking sends sampled frames and transcript excerpts to the configured model. Set `OPENAI_MODEL` to override the default model.

For Compose, place the key in a local `.env` file before starting. Model calls may incur provider charges.

## Architecture

* Next.js and React implement the studio, preview, timeline and editing controls.
* FastAPI handles imports, projects, analysis jobs, presets, streaming and exports.
* FFmpeg performs scene analysis, conversion and rendering.
* MongoDB stores projects, captions, highlights, clips, presets and export records.
* GridFS stores original videos, playback files and rendered exports. The file endpoint supports byte ranges for playback.
* Celery and Redis provide background processing in Compose.

The application is designed as a local, single user MVP. YouTube imports depend on source availability and authorization. Long videos can require substantial processing time and disk space for temporary rendering files.
