# Foldline

Overnight print regression testing for a warehouse dispatch list. A web page can scroll. A printed page cannot. Foldline compares the order with the PDF that actually reaches the picker.

Work in progress for WeMakeDevs Night Shift. Tirion is the primary code author. Codex supports research, integration, debugging and interface design. The dispatch template and deterministic sample orders are a local test application. No customer data is used.

## Local verification

Use Node 24, Chrome, Python 3.9+ and Git. Run these commands in the repository.

~~~sh
npm ci
python -m pip install -r requirements.txt
node --test
~~~

The integration test prints a scrollable dispatch list in Chrome, then checks extraction and rendered token contrast before and after a print stylesheet is applied. It compares line IDs, SKUs, quantities and order. It does not certify a physical printer or every pixel of product descriptions.
