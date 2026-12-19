# Receipt Scanner 0.2

An installable, browser-only experiment for upright Aldi GBP receipts. Visit https://syntaxistaxsyn.github.io/receipt-scanner/ on Safari. Add to Home Screen, open the installed app online and wait for Offline ready. If upgrading from the capture demo, close other copies of the app and reopen after installation.

1. Capture stills or select several photos. Include the complete left and right columns. Use portrait orientation and overlap by at least five lines with different products.
2. Check the thumbnail order. Select a photo and use Earlier or Later to move it. Include a clear photo of the printed total if possible.
3. Tap Read receipt and keep the app open. It runs sequentially in a local worker. Cancel stops processing. Completed sections can be reused.
4. Check warnings, the sum, all uncertain rows and the joins. A matching sum does not establish correct product codes, descriptions or coverage. The app preserves both sections at uncertain joins. Tap a line to inspect, edit, delete or insert. Add missing lines as needed.
5. Export CSV before closing. Amounts are signed line totals in GBP. Multipack quantities and the printed item count are not extracted.

## Privacy and limits

No server OCR, analytics, remote inference or stored photo database. Images and edits are temporary and may disappear if iOS suspends the app. The browser stores static application assets, including the model files, for offline use. Hosting receives ordinary requests for those files. Save and share actions use your device. Avoid public uploads of real receipts.

This is a browser port of a tuned desktop pipeline. It expects overlapping close-ups with six-digit product numbers. It does not support automatic live scanning, arbitrary layouts or reliable full-length distant photographs. OCR errors may go unflagged. Performance and memory limits vary by phone.

## Development

Serve this directory via HTTPS or localhost. Run node test-merge.cjs to check synthetic joins. Bump the cache version in sw.js on releases and update the asset list when adding runtime files. GitHub Pages publishes the gh-pages branch. Keep private test data outside the published repository.

## Bundled components

- PaddleOCR PP-OCRv3 detection and recognition models, ONNX conversions distributed with rapidocr-onnxruntime 1.2.3. The character table is exported from the recognizer. See PaddleOCR-LICENSE.txt and RapidOCR-LICENSE.txt. Upstream https://github.com/PaddlePaddle/PaddleOCR and https://github.com/RapidAI/RapidOCR
- OpenCV 4.10.0 from @techstark/opencv-js 4.10.0-release.1. See opencv-LICENSE.txt and opencv-js-LICENSE.txt.
- ONNX Runtime Web 1.17.3, single-threaded WASM with SIMD where available. See onnxruntime-LICENSE.txt and onnxruntime-ThirdPartyNotices.txt.
