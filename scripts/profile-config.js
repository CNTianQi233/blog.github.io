'use strict';

function buildTokenMap(profile) {
  const site = profile.site || {};
  const author = profile.author || {};
  const github = profile.github || {};
  const contact = profile.contact || {};
  const footer = profile.footer || {};
  const year = String(new Date().getFullYear());
  const githubProfileUrl = github.profile_url || (github.username ? `https://github.com/${github.username}` : '');
  const sourceRepoUrl = footer.source_repo_url || (github.site_repo ? `https://github.com/${github.site_repo}` : '');

  return {
    year,
    'site.title': site.title || '',
    'site.subtitle': site.subtitle || '',
    'site.description': site.description || '',
    'site.avatar': site.avatar || '',
    'author.id': author.id || '',
    'author.name': author.name || '',
    'author.alias': author.alias || '',
    'author.bio': author.bio || author.description || site.description || '',
    'author.tagline': author.tagline || '',
    'github.username': github.username || '',
    'github.profile_url': githubProfileUrl,
    'github.site_repo': github.site_repo || '',
    'contact.email': contact.email || '',
    'contact.discord': contact.discord || '',
    'contact.qq': contact.qq || '',
    'footer.source_repo_url': sourceRepoUrl,
    'footer.source_repo_label': footer.source_repo_label || github.site_repo || 'GitHub',
  };
}

function interpolateString(value, tokens) {
  if (typeof value !== 'string') {
    return value;
  }
  let output = value;
  for (let index = 0; index < 3; index += 1) {
    output = output.replace(/\{([^}]+)\}/g, (match, key) => {
      const normalizedKey = key.trim();
      return Object.prototype.hasOwnProperty.call(tokens, normalizedKey) ? tokens[normalizedKey] : '';
    });
  }
  return output;
}

function interpolateDeep(value, tokens) {
  if (Array.isArray(value)) {
    return value.map((item) => interpolateDeep(item, tokens));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, interpolateDeep(item, tokens)])
    );
  }
  return interpolateString(value, tokens);
}

function ensureLeadingSlash(url) {
  if (!url || /^([a-z]+:)?\/\//i.test(url) || url.startsWith('mailto:') || url.startsWith('/')) {
    return url;
  }
  return `/${url}`;
}

function normalizeRoot(root) {
  if (!root || root === '/') {
    return '/';
  }
  const trimmed = String(root).trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

function resolveSiteUrl(url, root) {
  const normalizedUrl = ensureLeadingSlash(url);
  if (!normalizedUrl || /^([a-z]+:)?\/\//i.test(normalizedUrl) || normalizedUrl.startsWith('mailto:') || normalizedUrl.startsWith('#')) {
    return normalizedUrl;
  }
  if (root === '/') {
    return normalizedUrl;
  }
  return `${root}${normalizedUrl.replace(/^\/+/, '')}`;
}

function rewriteInternalMarkdownLinks(content, root) {
  if (!content || root === '/') {
    return content;
  }
  return content.replace(/\]\((\/(?!\/)[^)]+)\)/g, (match, path) => `](${resolveSiteUrl(path, root)})`);
}

function buildFooterContent(profile, tokens, root) {
  const template = profile.footer?.content_template;
  if (template && template.length > 0) {
    return rewriteInternalMarkdownLinks(interpolateString(template, tokens), root);
  }

  const lines = [];
  lines.push(`© 2024 - ${tokens.year} [${tokens['author.name']}](/about/) Powered by [Hexo](https://hexo.io/) & [Stellar](https://xaoxuu.com/wiki/stellar/)`);
  if (tokens['footer.source_repo_url']) {
    lines.push(`本站源代码仓库见 [${tokens['footer.source_repo_label']}](${tokens['footer.source_repo_url']})`);
  }
  lines.push('本站所有文章除特别声明外，均采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 许可协议，转载请注明出处。');
  if (tokens['contact.email']) {
    lines.push(`联系我：[${tokens['contact.email']}](mailto:${tokens['contact.email']})`);
  }
  return rewriteInternalMarkdownLinks(lines.join('\n'), root);
}

function buildWelcomeContent(profile) {
  const authorName = profile.author?.name || '站长';
  return [
    '<blockquote class="portal-welcome">',
    '<p>感谢来访。<br>这里放的是折腾记录、项目笔记与日常想法。<br>那么，祝你今天也过得顺利。</p>',
    `<div class="portal-sign">——${authorName}</div>`,
    '</blockquote>',
  ].join('');
}

function buildNavItems(profile, authorId, root) {
  const configuredItems = Array.isArray(profile.sidebar_nav?.items) ? profile.sidebar_nav.items : [];
  const fallbackItems = [
    { title: '首页', url: '/' },
    { title: '关于', url: '/about/' },
    { title: '作者', url: `/author/${authorId}/` },
    { title: '归档', url: '/archives/' },
    { title: 'GitHub', url: profile.github?.profile_url || '' },
    { title: '邮箱', url: profile.contact?.email ? `mailto:${profile.contact.email}` : '' },
  ];

  return (configuredItems.length > 0 ? configuredItems : fallbackItems)
    .filter((item) => item && item.title && item.url)
    .map((item) => ({
      title: item.title,
      url: resolveSiteUrl(item.url, root),
      icon: item.icon,
    }));
}

function buildLeftbar() {
  const widgets = ['portal_welcome', 'portal_nav', 'recent'];
  return widgets.join(', ');
}

hexo.extend.filter.register('before_generate', function () {
  const data = hexo.locals.get('data') || {};
  const rawProfile = data.profile;
  if (!rawProfile) {
    return;
  }

  const tokens = buildTokenMap(rawProfile);
  const profile = interpolateDeep(rawProfile, tokens);
  const theme = hexo.theme.config;
  const site = profile.site || {};
  const author = profile.author || {};
  const github = profile.github || {};
  const footer = profile.footer || {};
  const root = normalizeRoot(hexo.config.root);
  const leftbarWidgets = buildLeftbar();
  const authorId = author.id || 'profile';
  const authorBaseDir = theme.site_tree?.author?.base_dir || 'author';
  const authorEntry = {
    name: author.name || hexo.config.author || 'Anonymity',
    avatar: resolveSiteUrl(author.avatar || site.avatar || hexo.config.avatar || '', root),
    desc: author.bio || author.description || site.description || '',
    description: author.bio || author.description || site.description || '',
    path: `${authorBaseDir}/${authorId}/index.html`,
  };

  if (site.title) hexo.config.title = site.title;
  if (Object.prototype.hasOwnProperty.call(site, 'subtitle')) hexo.config.subtitle = site.subtitle;
  if (site.description) hexo.config.description = site.description;
  if (site.keywords) hexo.config.keywords = Array.isArray(site.keywords) ? site.keywords.join(', ') : String(site.keywords);
  if (site.language) hexo.config.language = site.language;
  if (authorEntry.avatar) hexo.config.avatar = authorEntry.avatar;
  if (author.name) hexo.config.author = author.name;
  hexo.config.root = root;

  theme.authors = { [authorId]: authorEntry };
  theme.default_author = authorEntry;
  theme.widgets = theme.widgets || {};
  theme.logo = theme.logo || {};
  theme.inject = theme.inject || {};
  theme.inject.head = [
    ...(Array.isArray(theme.inject.head) ? theme.inject.head.filter((item) => !/sidebar-nav-layout\.css|about-components\.css/.test(item)) : []),
    `<link rel="stylesheet" href="${resolveSiteUrl('/css/sidebar-nav-layout.css', root)}">`,
    `<link rel="stylesheet" href="${resolveSiteUrl('/css/about-components.css', root)}">`,
  ];
  theme.logo.avatar = `[${authorEntry.avatar}](/about/)`;
  theme.logo.title = `[${hexo.config.title || site.title || ''}](${root})`;
  theme.logo.subtitle = hexo.config.subtitle || site.subtitle || '';

  if (theme.style?.site?.['background-image']) {
    theme.style.site['background-image'] = String(theme.style.site['background-image']).replace(
      /url\((['"]?)\/(?!\/)([^'")]+)\1\)/g,
      (match, quote, path) => `url(${quote}${resolveSiteUrl(`/${path}`, root)}${quote})`
    );
  }

  theme.widgets.portal_welcome = {
    layout: 'markdown',
    content: buildWelcomeContent(profile),
  };
  theme.widgets.portal_nav = {
    layout: 'linklist',
    columns: Number(profile.sidebar_nav?.columns) || 2,
    items: buildNavItems(profile, authorId, root),
  };
  theme.widgets.profile_author = { layout: 'author', avatar: true };
  delete theme.widgets.profile_github;

  if (theme.site_tree?.home) theme.site_tree.home.leftbar = leftbarWidgets;
  if (theme.site_tree?.index_blog) theme.site_tree.index_blog.leftbar = leftbarWidgets;
  if (theme.site_tree?.post) theme.site_tree.post.leftbar = leftbarWidgets;
  if (theme.site_tree?.page) theme.site_tree.page.leftbar = leftbarWidgets;
  if (theme.site_tree?.author) theme.site_tree.author.leftbar = leftbarWidgets;

  if (Array.isArray(profile.menu) && profile.menu.length > 0) {
    theme.menubar.columns = profile.menu.length;
    theme.menubar.items = profile.menu.map((item) => ({
      ...item,
      url: ensureLeadingSlash(item.url),
    }));
  }

  if (footer.social) {
    theme.footer.social = Object.fromEntries(
      Object.entries(footer.social)
        .filter(([, item]) => item && item.url)
        .map(([key, item]) => [key, { ...item, url: ensureLeadingSlash(item.url) }])
    );
  }
  theme.footer.content = buildFooterContent(profile, buildTokenMap(profile), root);
});
