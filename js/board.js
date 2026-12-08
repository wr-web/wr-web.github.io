(function () {
  var root = document.getElementById('board');
  if (!root || !window.fetch) return;

  var dataUrl = root.getAttribute('data-data-url');
  var repo = root.getAttribute('data-repo') || '';
  var issueNumber = parseInt(root.getAttribute('data-issue') || '0', 10);
  var app = document.getElementById('board-app');
  var statusEl = document.getElementById('board-status');
  var issueLink = document.getElementById('board-issue-link');
  var issueUrl = repo && issueNumber ? 'https://github.com/' + repo + '/issues/' + issueNumber : (repo ? 'https://github.com/' + repo + '/issues' : '#');
  issueLink.href = issueUrl;

  var state = { data: null, issue: null, comments: [] };

  function updateIssueTarget(data) {
    var control = data && data.control;
    if (control && control.repo) repo = control.repo;
    if (control && Number(control.issue)) issueNumber = Number(control.issue);
    issueUrl = repo && issueNumber
      ? 'https://github.com/' + repo + '/issues/' + issueNumber
      : (repo ? 'https://github.com/' + repo + '/issues' : '#');
    if (issueLink) issueLink.href = issueUrl;
  }

  if (app && !app.querySelector('.board-grid')) {
    var template = document.getElementById('board-template');
    if (template && template.content) {
      app.innerHTML = '';
      app.appendChild(template.content.cloneNode(true));
    }
  }

  function syncPrToggle() {
    var button = document.getElementById('board-pr-toggle');
    if (!button) return;
    var groups = document.querySelectorAll('.pr-group');
    var anyClosed = Array.prototype.some.call(groups, function (group) { return !group.open; });
    button.textContent = anyClosed ? '展开全部' : '收起全部';
  }

  var prToggle = document.getElementById('board-pr-toggle');
  if (prToggle) {
    prToggle.addEventListener('click', function () {
      var groups = document.querySelectorAll('.pr-group');
      var anyClosed = Array.prototype.some.call(groups, function (group) { return !group.open; });
      Array.prototype.forEach.call(groups, function (group) { group.open = anyClosed; });
      syncPrToggle();
    });
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmt(n) {
    n = Number(n) || 0;
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n);
  }

  function timeAgo(iso) {
    if (!iso) return '未知时间';
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return String(iso);
    var diff = Math.max(0, Date.now() - t) / 1000;
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    if (diff < 86400 * 30) return Math.floor(diff / 86400) + ' 天前';
    return new Date(t).toISOString().slice(0, 10);
  }

  function statusClass(status) {
    var s = String(status || '').toLowerCase();
    if (/run|active|working|streaming|in_progress/.test(s)) return 'status-active';
    if (/fail|error|abort|cancel/.test(s)) return 'status-error';
    if (/done|complete|success|idle|ready/.test(s)) return 'status-done';
    return 'status-idle';
  }

  function metric(value, label) {
    return '<div class="metric"><strong>' + esc(value) + '</strong><span>' + esc(label) + '</span></div>';
  }

  function renderZcode(z) {
    z = z || {};
    var recent = Array.isArray(z.recent) ? z.recent : [];
    var items = recent.slice(0, 5).map(function (item) {
      return '<li>' +
        '<span class="progress-title"><span class="status ' + statusClass(item.status) + '"></span>' + esc(item.title || '(未命名会话)') + '</span>' +
        '<span class="progress-meta">' + esc(item.directory || '') + (item.directory ? ' · ' : '') + timeAgo(item.updatedAt) + '</span>' +
        '</li>';
    }).join('');
    return '' +
      '<div class="metric-row">' +
      metric(fmt(z.todaySessions), '今日会话') +
      metric(fmt(z.activeSessions), '最近活跃') +
      metric(fmt(z.todayTokens), '今日 tokens') +
      metric(fmt(z.totalSessions), '累计会话') +
      '</div>' +
      '<ul class="progress-list">' + (items || '<li class="board-empty">暂无本地 ZCode 会话</li>') + '</ul>';
  }

  function renderOpenbot(o) {
    o = o || {};
    var recent = Array.isArray(o.recent) ? o.recent : [];
    var roster = Array.isArray(o.roster) ? o.roster : [];
    var items = recent.slice(0, 5).map(function (item) {
      return '<li>' +
        '<span class="progress-title"><span class="status ' + statusClass(item.status) + '"></span>' + esc(item.agent || 'OpenBot') + ' · ' + esc(item.title || '(未命名线程)') + '</span>' +
        '<span class="progress-meta">' + esc(item.model || '') + (item.model ? ' · ' : '') + timeAgo(item.updatedAt) + '</span>' +
        '</li>';
    }).join('');
    var rosterLine = roster.length
      ? '<div class="board-roster"><span>助手</span>' + roster.map(function (agent) {
        return '<code>' + esc(agent.name || 'OpenBot') + '</code>';
      }).join(' ') + '</div>'
      : '';
    return '' +
      '<div class="metric-row">' +
      metric(fmt(o.agents), 'Agents') +
      metric(fmt(o.threads), 'Threads') +
      metric(fmt(o.turns), 'Turns') +
      metric(fmt(o.activeTurns), '进行中') +
      '</div>' +
      rosterLine +
      '<ul class="progress-list">' + (items || '<li class="board-empty">暂无 OpenBot 数据</li>') + '</ul>';
  }

  function renderRuns(runs) {
    var list = Array.isArray(runs) ? runs.slice(0, 8) : [];
    if (!list.length) return '<div class="board-empty">还没有由看板触发过的 session。</div>';
    return list.map(function (run) {
      var label = run.status === 'running' ? '运行中' : run.status === 'error' ? '失败' : '完成';
      var detail = run.summary || run.instruction || '';
      if (detail.length > 150) detail = detail.slice(0, 150) + '…';
      var link = run.url ? '<a class="text-link" href="' + esc(run.url) + '" target="_blank" rel="noopener">查看</a>' : '';
      return '<div class="run">' +
        '<div class="run-status"><span class="status ' + statusClass(run.status) + '"></span>' + label + '<br>' + timeAgo(run.startedAt) + '</div>' +
        '<div class="run-body"><strong>' + esc(detail || '(无摘要)') + '</strong><small>' + esc(run.source || 'comment') + (run.sessionId ? ' · ' + esc(run.sessionId) : '') + ' ' + link + '</small></div>' +
        '</div>';
    }).join('');
  }

  function scoreClass(score) {
    return 'score-' + (score >= 1 && score <= 6 ? score : 0);
  }

  function renderPrRow(pr) {
    var statusText = pr.statusText || (pr.status === 'conflict' ? '合并冲突' : pr.status === 'draft' ? '草稿' : pr.status === 'needs-proof' ? '需要 proof' : pr.status === 'waiting' ? '等待维护者' : pr.status === 'ready' ? 'ready' : 'Open');
    var mergeText = pr.mergeable === 'clean' ? '可合并' : pr.mergeable === 'conflict' ? '冲突' : '未知';
    var sub = [pr.priority, pr.proof ? 'proof: ' + pr.proof : ''].filter(Boolean).join(' · ');
    return '<tr>' +
      '<td class="pr-main"><a href="' + esc(pr.url) + '" target="_blank" rel="noopener"><span class="pr-number">#' + esc(pr.number) + '</span> ' + esc(pr.title) + '</a>' +
      (sub ? '<span class="pr-sub">' + esc(sub) + '</span>' : '') + '</td>' +
      '<td><span class="score-badge ' + scoreClass(pr.score) + '">' + (pr.score ? pr.score + '/6' : '—') + (pr.ratingEmoji ? ' ' + esc(pr.ratingEmoji) : '') + '</span></td>' +
      '<td><span class="status-pill status-' + esc(pr.status) + '">' + esc(statusText) + '</span></td>' +
      '<td><span class="merge-pill merge-' + esc(pr.mergeable) + '">' + mergeText + '</span></td>' +
      '<td class="pr-updated">' + timeAgo(pr.updatedAt) + '</td>' +
      '</tr>';
  }

  function normalizePullRequests(data) {
    if (data && Array.isArray(data.projects)) return data;
    if (data && Array.isArray(data.prs)) {
      var scored = data.prs.filter(function (pr) { return pr.score > 0; });
      return {
        total: data.total || data.prs.length,
        projectCount: 1,
        averageScore: data.averageScore || 0,
        scored: scored.length,
        projects: [{
          repo: 'openclaw/openclaw',
          total: data.total || data.prs.length,
          scored: scored.length,
          averageScore: data.averageScore || 0,
          counts: data.counts || {},
          prs: data.prs
        }]
      };
    }
    return { total: 0, projectCount: 0, averageScore: 0, scored: 0, projects: [] };
  }

  function groupMeta(group) {
    var bits = [group.total + ' PR'];
    var counts = group.counts || {};
    if (group.scored) bits.push('avg ' + group.averageScore + '/6');
    if (counts.ready) bits.push(counts.ready + ' ready');
    if (counts.waiting) bits.push(counts.waiting + ' waiting');
    if (counts.needsProof) bits.push(counts.needsProof + ' needs proof');
    if (counts.conflict) bits.push(counts.conflict + ' conflict');
    if (counts.draft) bits.push(counts.draft + ' draft');
    if (counts.changes) bits.push(counts.changes + ' changes');
    if (group.latestCreatedAt) bits.push('最新 ' + timeAgo(group.latestCreatedAt));
    return bits.join(' · ');
  }

  function renderPullRequests(raw) {
    var data = normalizePullRequests(raw);
    var note = document.getElementById('board-pr-note');
    var hasProjects = data.projects.length > 0;
    if (note) {
      if (data.error && hasProjects) note.textContent = '刷新失败，显示上次数据 · ' + data.total + ' 个 open · ' + data.projectCount + ' 个项目';
      else if (data.error) note.textContent = '读取失败';
      else if (!hasProjects) note.textContent = '暂无 open PR';
      else note.textContent = data.total + ' 个 open · ' + data.projectCount + ' 个项目 · ' +
        data.scored + ' 个有评分 · 平均 ' + data.averageScore + '/6 · 最新优先';
    }
    if (data.error && !hasProjects) return '<div class="board-error">PR 数据读取失败：' + esc(data.error) + '</div>';
    if (!hasProjects) return '<div class="board-empty">还没有 open PR。</div>';

    var warning = data.error
      ? '<div class="board-error board-warn">PR 刷新失败，显示上次数据：' + esc(data.error) + '</div>'
      : '';
    return warning + data.projects.map(function (group, index) {
      var rows = group.prs.map(renderPrRow).join('');
      var open = index === 0 ? ' open' : '';
      return '<details class="pr-group"' + open + '>' +
        '<summary><span class="pr-repo">' + esc(group.repo) + '</span><span class="pr-group-meta">' + esc(groupMeta(group)) + '</span></summary>' +
        '<div class="pr-table-wrap"><table class="pr-table"><thead><tr><th>PR</th><th>分数</th><th>状态</th><th>合并</th><th>更新</th></tr></thead><tbody>' +
        rows + '</tbody></table></div>' +
        '</details>';
    }).join('');
  }

  function renderControl() {
    var labels = document.getElementById('board-labels');
    var commands = document.getElementById('board-commands');
    if (!labels || !commands) return;
    var issueLabels = state.issue && Array.isArray(state.issue.labels) ? state.issue.labels : [];
    var extra = state.data && state.data.control && Array.isArray(state.data.control.labels) ? state.data.control.labels : [];
    var names = [];
    issueLabels.forEach(function (l) { if (l && l.name && names.indexOf(l.name) < 0) names.push(l.name); });
    extra.forEach(function (l) { if (l && names.indexOf(l) < 0) names.push(l); });
    labels.innerHTML = names.length
      ? names.map(function (name) { return '<span class="label">' + esc(name) + '</span>'; }).join('')
      : '<span class="label">board</span><span class="label">focus:zcode</span><span class="label">focus:openbot</span>';

    var annotation = document.getElementById('board-annotation');
    if (annotation) {
      var issueBody = state.issue && state.issue.body ? String(state.issue.body).trim() : '';
      annotation.innerHTML = issueBody
        ? '<details class="annotation"><summary>Issue 说明 / 标注</summary><p class="command-body">' + esc(issueBody.slice(0, 1600)) + '</p></details>'
        : '';
    }

    var comments = state.comments.filter(function (c) {
      return c.user && c.user.login === 'wr-web' && c.body && c.body.indexOf('<!-- board-bot -->') < 0;
    }).sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); }).slice(0, 6);

    if (!comments.length) {
      commands.innerHTML = '<div class="board-empty">还没有来自 @wr-web 的指令。到 Issue 里留一条评论即可触发本地 session。</div>';
      return;
    }
    commands.innerHTML = comments.map(function (c) {
      var body = c.body.trim();
      if (body.length > 260) body = body.slice(0, 260) + '…';
      return '<div class="command">' +
        '<div class="command-head"><span>' + timeAgo(c.created_at) + '</span><a href="' + esc(c.html_url) + '" target="_blank" rel="noopener">#' + esc(String(c.id).slice(-4)) + '</a></div>' +
        '<p class="command-body">' + esc(body) + '</p>' +
        '</div>';
    }).join('');
  }

  function render() {
    var data = state.data || {};
    var zcode = document.querySelector('[data-card="zcode"]');
    var openbot = document.querySelector('[data-card="openbot"]');
    if (zcode) zcode.innerHTML = '<div class="card-top"><span class="dot dot-zcode"></span><h2>ZCode</h2></div>' + renderZcode(data.zcode);
    if (openbot) openbot.innerHTML = '<div class="card-top"><span class="dot dot-openbot"></span><h2>OpenBot</h2></div>' + renderOpenbot(data.openbot);
    var prs = document.getElementById('board-prs');
    if (prs) {
      var openRepos = Array.prototype.map.call(
        prs.querySelectorAll('.pr-group[open] .pr-repo'),
        function (el) { return el.textContent; }
      );
      prs.innerHTML = renderPullRequests(data.pullRequests || data.openclaw);
      if (openRepos.length) {
        Array.prototype.forEach.call(prs.querySelectorAll('.pr-group'), function (group) {
          var repo = group.querySelector('.pr-repo');
          if (repo && openRepos.indexOf(repo.textContent) >= 0) group.open = true;
        });
      }
      syncPrToggle();
    }
    var runs = document.getElementById('board-runs');
    if (runs) runs.innerHTML = renderRuns(data.runs);
    var runsNote = document.getElementById('board-runs-note');
    if (runsNote) runsNote.textContent = Array.isArray(data.runs) && data.runs.length ? data.runs.length + ' 条' : '';
    renderControl();
    statusEl.textContent = data.generatedAt ? '本地数据同步于 ' + timeAgo(data.generatedAt) : '等待本地同步';
  }

  function loadData() {
    return fetch(dataUrl + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (json) {
        state.data = json;
        updateIssueTarget(json);
        render();
      });
  }

  function loadGitHub() {
    if (!repo || !issueNumber) {
      renderControl();
      return Promise.resolve();
    }
    var issueApi = 'https://api.github.com/repos/' + repo + '/issues/' + issueNumber;
    var commentsApi = issueApi + '/comments?per_page=100';
    return Promise.all([
      fetch(issueApi, { headers: { Accept: 'application/vnd.github+json' } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      fetch(commentsApi, { headers: { Accept: 'application/vnd.github+json' } }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; })
    ]).then(function (result) {
      state.issue = result[0];
      state.comments = Array.isArray(result[1]) ? result[1] : [];
      renderControl();
    });
  }

  function refresh() {
    loadData().then(loadGitHub).catch(function (err) {
      statusEl.textContent = '同步失败：' + err.message;
      if (app.querySelector('.board-loading')) {
        app.innerHTML = '<div class="board-error">暂时读不到看板数据。请确认本地 collector 已运行并推送 board-data.json。</div>';
      }
    });
  }

  refresh();
  setInterval(loadData, 60000);
})();
