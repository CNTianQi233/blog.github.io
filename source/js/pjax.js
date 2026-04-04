/**
 * 轻量级 PJAX —— 仅异步加载页面变化部分
 * 保留导航栏、背景等不变元素，只替换主内容区域
 */
(function () {
  'use strict';

  const CONTAINER_ID = 'start';
  const TRANSITION_MS = 200;

  let isNavigating = false;

  /* ---- 工具 ---- */
  function isInternalLink(a) {
    if (!a || !a.href) return false;
    // 纯锚点链接（#xxx）是页内跳转，让浏览器原生处理
    var rawHref = a.getAttribute('href');
    if (rawHref && rawHref.charAt(0) === '#') return false;
    if (a.target === '_blank') return false;
    if (a.hasAttribute('download')) return false;
    const url = new URL(a.href, location.origin);
    if (url.origin !== location.origin) return false;
    if (url.pathname === location.pathname && url.hash) return false;
    return true;
  }

  function extractContent(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const container = doc.getElementById(CONTAINER_ID);
    const title = doc.title;
    // 提取需要更新的 meta
    const metas = {};
    doc.querySelectorAll('meta[name]').forEach(function (m) {
      metas[m.name] = m.content;
    });
    return { container: container, title: title, metas: metas };
  }

  function reinitScripts() {
    // 重新初始化 Stellar 的核心功能
    if (typeof init !== 'undefined') {
      if (init.toc) init.toc();
      if (init.sidebar) init.sidebar();
      if (init.relativeDate) {
        init.relativeDate(document.querySelectorAll('#post-meta time'));
      }
      if (init.registerTabsTag) init.registerTabsTag();
    }
    // 重新触发懒加载等
    if (typeof LazyLoad !== 'undefined') {
      new LazyLoad();
    }
    // 重新初始化 ScrollReveal
    if (typeof ScrollReveal !== 'undefined') {
      var sr = { distance: '8px', duration: 500, interval: 50, scale: 1, opacity: 0, easing: 'ease-out' };
      ScrollReveal({ container: '.widgets' }).reveal('.slide-up', sr);
      ScrollReveal({ container: '.l_main' }).reveal('.slide-up', sr);
      ScrollReveal({ container: '.l_right' }).reveal('.slide-up', sr);
    }
    // 滚动到顶部
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* ---- 核心导航 ---- */
  function navigate(url, isPop) {
    if (isNavigating) return;
    isNavigating = true;

    var container = document.getElementById(CONTAINER_ID);
    if (!container) {
      location.href = url;
      return;
    }

    // 淡出
    container.style.transition = 'opacity ' + TRANSITION_MS + 'ms ease';
    container.style.opacity = '0';

    fetch(url, { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error(res.status);
        return res.text();
      })
      .then(function (html) {
        var data = extractContent(html);
        if (!data.container) {
          location.href = url;
          return;
        }

        // 替换内容
        container.innerHTML = data.container.innerHTML;
        // 同步属性
        var attrs = data.container.attributes;
        for (var i = 0; i < attrs.length; i++) {
          container.setAttribute(attrs[i].name, attrs[i].value);
        }

        // 更新标题
        document.title = data.title;

        // 更新 URL（非 popstate 时）
        if (!isPop) {
          history.pushState({ pjax: true, url: url }, data.title, url);
        }

        // 执行新内容中的 <script>
        container.querySelectorAll('script').forEach(function (oldScript) {
          var newScript = document.createElement('script');
          if (oldScript.src) {
            newScript.src = oldScript.src;
          } else {
            newScript.textContent = oldScript.textContent;
          }
          oldScript.parentNode.replaceChild(newScript, oldScript);
        });

        // 淡入
        requestAnimationFrame(function () {
          container.style.opacity = '1';
          setTimeout(function () {
            container.style.transition = '';
            isNavigating = false;
          }, TRANSITION_MS);
        });

        // 重新初始化
        reinitScripts();
      })
      .catch(function () {
        location.href = url;
      });
  }

  /* ---- 事件绑定 ---- */
  // 委托点击事件
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (!a) return;
    if (!isInternalLink(a)) return;
    e.preventDefault();
    if (a.href === location.href) return;
    navigate(a.href, false);
  });

  // 浏览器前进/后退
  window.addEventListener('popstate', function (e) {
    if (e.state && e.state.pjax) {
      navigate(e.state.url, true);
    } else {
      // 初始状态或非 pjax 记录
      navigate(location.href, true);
    }
  });

  // 记录初始状态
  history.replaceState({ pjax: true, url: location.href }, document.title, location.href);
})();
