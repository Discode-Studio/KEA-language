(() => {
  "use strict";

  const examples = {
    starter: `[keafile]

_ENTRY_

name: "My KEA project",
version: "1.0",
enabled: true,

_END_
`,
    nested: `[keafile]

_ENTRY_

application: {
    name: "KEA Studio Demo",
    version: "1.0",
    features: [
        "Edit KEA",
        "Evaluate a preview",
        random("Readable", "Flexible", "Structured"),
    ],
},
server: {
    port: rr(8000, 9000),
    timeout: range("10-60"),
    secure: true,
}

_END_
`,
  };

  const editor = document.getElementById("kea-source");
  const result = document.getElementById("kea-result");
  const status = document.getElementById("demo-status");
  const errorMessage = document.getElementById("demo-error");
  const sampleSelect = document.getElementById("demo-sample");

  function showError(error) {
    result.textContent = "";
    status.textContent = "Preview could not be evaluated.";
    status.classList.add("demo-status-error");
    if (error instanceof window.KeaParser.KeaParseError) {
      const location = window.KeaParser.locationAt(editor.value, error.position);
      errorMessage.textContent = `${error.message} (line ${location.line}, column ${location.column})`;
    } else {
      errorMessage.textContent = error.message || "An unexpected error occurred.";
    }
  }

  function evaluate() {
    errorMessage.textContent = "";
    status.classList.remove("demo-status-error");
    try {
      const value = window.KeaParser.parse(editor.value);
      result.textContent = JSON.stringify(value, null, 2);
      status.textContent = "Preview updated. Random functions are evaluated again each time.";
    } catch (error) {
      showError(error);
    }
  }

  document.getElementById("evaluate-demo").addEventListener("click", evaluate);
  document.getElementById("load-sample").addEventListener("click", () => {
    editor.value = examples[sampleSelect.value];
    evaluate();
    editor.focus();
  });
  editor.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      editor.setRangeText("    ", start, end, "end");
    }
  });

  evaluate();
})();
