// Self-contained markup; no shared auth component or business action is mounted.
export const ownershipCheckHtml = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>原数据归属核验 · 智算万象</title>
<link rel="icon" href="data:,"><link rel="stylesheet" href="/ownership-check.css">
<script src="/ownership-check-client.js" defer></script></head>
<body><main class="check-sheet"><header class="check-masthead"><a href="/">智算万象</a><span>数据核对 / 只读</span></header>
<div class="check-layout"><section class="check-main" aria-labelledby="check-title"><p class="check-kicker">原浏览器，认一认。</p>
<h1 id="check-title">这份记录，<br>你还拿着钥匙吗？</h1><p class="check-lead">用原来的浏览器打开。<br>只查已有凭证。</p>
<div class="check-address"><span>当前地址</span><strong id="check-address">原 3000 主站</strong></div>
<button id="check-button" type="button">核对现有凭证 <span aria-hidden="true">只读</span></button>
<p class="check-small">不登录，也不创建凭证。</p>
<section id="check-result" class="check-result" aria-labelledby="result-title" aria-live="polite" aria-busy="false">
<p class="check-kicker">本次核验</p><h2 id="result-title">点一下，再看结果。</h2><p id="result-detail">页面不会自动核验。</p>
<dl id="result-groups" hidden></dl><p id="result-time" class="check-small"></p>
<p class="check-isolation">未确认的数据继续隔离。</p></section>
<noscript><p>请启用此页脚本。</p><p>脚本只发送只读请求。</p></noscript></section>
<aside class="check-notes" aria-label="核验说明"><p class="check-index">01 — 11</p><h2>先认钥匙，<br>再谈归属。</h2>
<p>范围：11 组，835 条。</p><p>只显示凭证匹配的组。</p><p>数量以获批备份为准。</p>
<hr><p>不创建或续期 Cookie。</p><p>不绑定账号，不迁移。</p><p>主站与原阿洛照常。</p>
<hr><h3>没匹配上？</h3><p>换回当时的浏览器。</p><p>核对原来的访问地址。</p><p>两个主机名要分开试。</p><code>localhost / 127.0.0.1</code>
<p>别清理原浏览器资料。</p><p>别发送凭证或 Key。</p><hr><p class="check-small">匹配只证明凭证控制权。</p><p class="check-small">真实归属仍需另行确认。</p></aside></div>
<footer>本页不保存核验结果。<br>可记下组号，继续核对。</footer></main></body></html>`;
