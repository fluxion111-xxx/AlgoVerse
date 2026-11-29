(() => {
  'use strict';
  const button = document.getElementById('check-button');
  const result = document.getElementById('check-result');
  const title = document.getElementById('result-title');
  const detail = document.getElementById('result-detail');
  const groups = document.getElementById('result-groups');
  const time = document.getElementById('result-time');
  document.getElementById('check-address').textContent = location.origin;
  // Explicit click only. No timers, cookie/storage APIs, login or analytics.
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true; result.setAttribute('aria-busy', 'true');
    title.textContent = '正在核对已有凭证…'; detail.textContent = '不会创建或续期。';
    groups.replaceChildren(); groups.hidden = true; time.textContent = '';
    try {
      const response = await fetch('/api/business/ownership/check', {
        method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        headers: { 'X-AlgoVerse-Ownership-Check': 'read-only-v1' }, signal: AbortSignal.timeout(15000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 400 ? '凭证有歧义，请换原窗口。' : '核验暂不可用，请保留原窗口。');
      let matched = 0;
      for (const [key, label] of [['guest', '游客凭证'], ['account', '登录凭证']]) {
        const proof = data[key];
        if (proof?.status !== 'matched' || !/^G(?:0[1-9]|1[01])$/.test(proof.group?.id) || !Number.isInteger(proof.group.files)) continue;
        const row = document.createElement('div'), term = document.createElement('dt'), value = document.createElement('dd');
        term.textContent = label; value.textContent = `${proof.group.id} · ${proof.group.files} 条`;
        row.append(term, value); groups.append(row); matched++;
      }
      groups.hidden = matched === 0;
      title.textContent = matched ? '找到凭证匹配。' : '尚未匹配这批记录。';
      detail.textContent = matched ? '只证明现有凭证控制权。真实归属仍待确认。' : '请核对原地址和浏览器。别清理原浏览器资料。';
      const account = document.createElement('div'), term = document.createElement('dt'), value = document.createElement('dd');
      term.textContent = '登录核验';
      value.textContent = data.account?.status === 'disabled' ? '本站尚未启用' : data.account?.status === 'missing' ? '没有现有登录凭证' : data.account?.status === 'invalid' ? '凭证无效或已过期' : '已核对现有凭证';
      account.append(term, value); groups.append(account); groups.hidden = false;
      time.textContent = '核验时间：' + new Date(data.checkedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
    } catch (error) {
      title.textContent = '这次没核验成功。';
      detail.textContent = error instanceof Error && !['TypeError', 'TimeoutError'].includes(error.name) && error.message.startsWith('凭证有歧义') ? error.message : '核验暂不可用，请保留原窗口。';
    } finally { button.disabled = false; result.setAttribute('aria-busy', 'false'); }
  });
})();
