# Optional audio tracks

The renderer works without bundled tracks and synthesizes silent 48 kHz stereo AAC.
To provide royalty-free tracks, put each licensed audio file in this directory and
create `tracks.json` with one entry per file:

```json
[
  {
    "id": "sample-bed",
    "label": "Sample bed",
    "mood": "calm",
    "file": "sample-bed.mp3",
    "license": "Include the exact license and attribution"
  }
]
```

Only list audio you are authorized to distribute. The service reads duration with
ffprobe and applies fade-in/fade-out when the track is used. No tracks are bundled
by default.
