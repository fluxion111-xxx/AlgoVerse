(() => {
  const params = new URLSearchParams(location.search);
  if (!params.has("avlang") || params.has("level") || params.get("practice") === "1") return;
  const lesson = params.get("lesson");
  const texts = {
    cherry:["挑选 topic 提交","Cherry-pick topic","git cherry-pick topic"],
    detach:["检出父提交","Detach at parent","git checkout HEAD^"], preserve:["保存到 saved 分支","Keep at saved branch","git checkout -b saved"],
    commit:["提交","Commit","git commit"], branch:["建立 topic 分支","Create topic branch","git branch topic"],
    topic:["切到 topic","Switch to topic","git checkout topic"], main:["切到 main","Switch to main","git checkout main"],
    merge:["合并 topic","Merge topic","git merge topic"], rebase:["变基到 main","Rebase onto main","git rebase main"],
    revert:["撤销当前提交","Revert current commit","git revert HEAD"],
    fetch:["获取远端引用","Fetch remote refs","git fetch"], push:["推送当前分支","Push current branch","git push"],
    update:["拉取并变基","Pull with rebase","git pull --rebase"], remote:["模拟远端提交","Simulate remote commit","git fakeTeamwork"],
    first:["标记第一父提交","Mark first parent","git branch first HEAD^"],
    second:["标记第二父提交","Mark second parent","git branch second HEAD^2"],
    rescue:["保留恢复引用","Save a rescue branch","git branch rescue"],
    reset:["移动主分支","Move main back","git reset HEAD^"], restore:["恢复主分支","Restore main","git reset rescue"],
  };
  const presets = {
    cherry:["cherry","main","topic"],
    detached:["detach","commit","preserve","main"],
    merge:["merge","commit","topic","main"], rebase:["rebase","main","topic","commit"], revert:["revert","commit"],
    fetch:["remote","fetch"], rejected:["push","update","commit","remote"],
    parents:["first","second"], reset:["rescue","reset","restore"],
  };
  const panel = document.getElementById("git-lab-controls");
  const controls = presets[lesson] || ["branch","topic","commit","main","merge"];
  for (const key of controls) {
    const button = document.createElement("button");
    button.type = "button"; button.dataset.command = key;
    button.textContent = texts[key][params.get("avlang") === "en" ? 1 : 0];
    button.title = texts[key][2];
    button.onclick = () => {
      const field = document.getElementById("commandTextField");
      if (!field || !window.avGitTree) return;
      const draft = field.value;
      field.focus(); field.value = texts[key][2];
      field.dispatchEvent(new KeyboardEvent("keyup", {key:"Enter", code:"Enter", keyCode:13, which:13, bubbles:true}));
      field.value = draft;
      field.dispatchEvent(new Event("input", {bubbles:true}));
    };
    panel.append(button);
  }
  const localize = () => {
    const en = document.documentElement.lang.startsWith("en");
    for (const button of panel.children) button.textContent = texts[button.dataset.command][en ? 1 : 0];
  };
  new MutationObserver(localize).observe(document.documentElement, {attributes:true,attributeFilter:["lang"]});
})();
