# Pose model

Used by the guided session's camera check (Workouts). Everything runs on the device; video is never uploaded or saved.

- `vision_wasm_internal.js` / `.wasm`: from the npm package `@mediapipe/tasks-vision` 0.10.14, © Google LLC, Apache License 2.0.
- `pose_landmarker_lite.task`: MediaPipe Pose Landmarker (lite, float16, version 1), © Google LLC, Apache License 2.0.
  https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker

The SIMD build only: needs iOS Safari 16.4 or newer.
