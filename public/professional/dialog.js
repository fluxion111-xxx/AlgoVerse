// Opaque classroom frames cannot open browser confirmation prompts.
window.avDialog = function (message, confirmAction = false) {
  const dialog = document.createElement("dialog");
  const text = document.createElement("p");
  text.textContent = message;
  const actions = document.createElement("div");
  function addButton(value, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => dialog.close(value));
    actions.append(button);
  }
  const en = window.avLanguage === "en";
  if (confirmAction) addButton("cancel", en ? "Cancel" : "取消");
  addButton("ok", en ? "OK" : "确定");
  dialog.style.cssText =
    "max-width:min(25rem,80vw);color:#eee;background:linear-gradient(135deg,#282828,#141414);border:1px solid #777;padding:1.2rem";
  actions.style.cssText = "display:flex;justify-content:flex-end;gap:.6rem";
  dialog.append(text, actions);
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => {
        const accepted = dialog.returnValue === "ok";
        dialog.remove();
        resolve(accepted);
      },
      { once: true },
    );
    dialog.showModal();
  });
};
