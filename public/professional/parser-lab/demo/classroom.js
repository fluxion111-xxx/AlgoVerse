const lesson = new URLSearchParams(location.search).get("lesson");
if (lesson === "tokens") {
  document.querySelector("#init").textContent = "const offset = 12;\nlet width = offset + 4;";
}
Demo.visualizer();
if (lesson === "tokens") {
  const deadline = Date.now() + 10000;
  const showTokens = setInterval(() => {
    const ready = Boolean(window.avParsedVersion);
    if (ready || Date.now() >= deadline) clearInterval(showTokens);
    if (ready) document.querySelector("#show_tokens").click();
  }, 50);
}

window.avParserState = () => ({
  status: document.querySelector("#info")?.textContent,
  code: window.monaco?.editor.getModels()[0]?.getValue().slice(0, 1500),
  tokens: document.querySelector("#tokens").value.slice(0, 2200),
  syntax: document.querySelector("#syntax").value.slice(0, 2200),
});
