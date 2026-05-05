const PAGE_SIZE = 9;
const state = {
  route: "home",
  selectedId: null,
  query: "",
  sentiment: "全部",
  language: "全部",
  page: 1,
  searchResults: null // 新增：用于存放后端AI返回的数据
};

const dataset = window.MEME_DATA || { total: 0, categories: [], languages: [], items: [] };
const app = document.getElementById("app");

function getRouteParts() {
  const hash = window.location.hash.replace(/^#\//, "");
  if (!hash) return ["home"];
  return hash.split("/");
}

function syncRoute() {
  const [route, id] = getRouteParts();
  state.route = route || "home";
  state.selectedId = id || null;
  render();
}

function updateHash(nextHash) {
  window.location.hash = nextHash;
}

function countByLanguage(language) {
  return dataset.items.filter((item) => item.language === language).length;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildPoster(record, large = false) {
  const className = large ? "detail-visual" : "gallery-art";
  const folder = record.language === 'en' ? 'Eimages' : 'Cimages';
  
  // 1. 获取最原始的请求路径
  let primaryUrl = "";
  if (record.path) {
    primaryUrl = `http://39.105.131.140:8001${record.path}`;
  } else if (record.imageName) {
    primaryUrl = `http://39.105.131.140:8001/images/${folder}/${record.imageName}`;
  }
  
  // 修复路径格式问题：统一文件名格式为 Image_(数字).jpg
  // 服务器上实际存储的文件名格式是 Image_(数字).jpg
  if (primaryUrl) {
    // 使用更强大的正则表达式处理各种格式变体
    // 匹配：Image (123), Image_(123), Image_ (123), Image- (123), Image-(123), image_ (123) 等
    primaryUrl = primaryUrl.replace(/(image)[\s\-_]*(\()/gi, '$1_$2');
    // 确保下划线和括号之间没有空格
    primaryUrl = primaryUrl.replace(/image_\s*\(/gi, 'Image_(');
    // 确保首字母大写
    primaryUrl = primaryUrl.replace(/\bimage_\(/gi, 'Image_(');
  }

  // 2. 准备一条备用抢救路径（尝试多种可能的文件名格式来提高加载成功率）
  let backupUrls = [];
  const numMatch = primaryUrl.match(/image.*?(\d+)/i); // 忽略大小写提取数字
  if (numMatch) {
    const imageNum = numMatch[1];
    // 尝试多种可能的文件名格式
    backupUrls = [
      `http://39.105.131.140:8001/images/${folder}/Image- (${imageNum}).jpg`,      // Image- (123).jpg (中文标准格式)
      `http://39.105.131.140:8001/images/${folder}/image_ (${imageNum}).jpg`,     // image_ (123).jpg (英文标准格式，小写i+空格)
      `http://39.105.131.140:8001/images/${folder}/Image(${imageNum}).jpg`,       // Image(123).jpg
      `http://39.105.131.140:8001/images/${folder}/Image_${imageNum}.jpg`,        // Image_123.jpg
      `http://39.105.131.140:8001/images/${folder}/Image ${imageNum}.jpg`,        // Image 123.jpg
      `http://39.105.131.140:8001/images/${folder}/Image-${imageNum}.jpg`,        // Image-123.jpg
      `http://39.105.131.140:8001/images/${folder}/Image_ (${imageNum}).jpg`,     // Image_ (123).jpg
      `http://39.105.131.140:8001/images/${folder}/Image- ${imageNum}.jpg`,     // Image- (123).jpg
      `http://39.105.131.140:8001/images/${folder}/Image (${imageNum}).jpg`,      // Image (123).jpg
    ];
  }
  // 使用第一个作为主要备用路径
  let backupUrl = backupUrls[0] || primaryUrl;

  if (primaryUrl) {
    return `
      <div class="${className}" style="background: #eef3f7; padding: 0; position: relative; overflow: hidden; width: 100%; max-width:${large ? '400px' : '200px'}; aspect-ratio: 1;">
        <img data-src="${primaryUrl}" 
             src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Crect fill='%23eef3f7' width='200' height='200'/%3E%3Ctext fill='%23999' font-family='sans-serif' font-size='14' x='50%25' y='50%25' text-anchor='middle' dy='.3em'%3E加载中...%3C/text%3E%3C/svg%3E" 
             alt="表情包" 
             class="lazy-image" 
             style="width:100%; height:100%; object-fit:cover; border-radius:inherit; position: relative; z-index: 2;"
             data-backup-srcs='${JSON.stringify(backupUrls)}' 
             />

        <div style="display:none; width:100%; height:100%; background: linear-gradient(150deg, ${record.cardAccent || '#ccc'}33, #ffffff 44%, ${record.cardAccent || '#ccc'}99); place-items: center; position: absolute; inset: 0; z-index: 1;">
          <div class="emoji" style="font-size: ${large ? '8rem' : '4rem'};">${record.emoji || '🐱'}</div>
        </div>
      </div>
    `;
  }

  return `
    <div class="${className}" style="background: linear-gradient(150deg, ${record.cardAccent || '#ccc'}33, #ffffff 44%, ${record.cardAccent || '#ccc'}99);">
      <div class="emoji">${record.emoji || '🤔'}</div>
    </div>
  `;
}
function filterItems() {
  // 1. 如果当前有 AI 搜索结果，并且搜索框确实有文字，优先展示 AI 结果
  if (state.searchResults !== null && state.query.trim() !== "") {
      return state.searchResults;
  }

  // 2. 否则，展示完整的本地默认图库（解决点击更多图片没内容的 Bug）
  const query = state.query.trim().toLowerCase();
  return dataset.items.filter((item) => {
    // 兼容搜索原文和图片名
    const textMatch = (item.searchText && item.searchText.includes(query)) || 
                      (item.imageName && item.imageName.toLowerCase().includes(query));
    
    const matchedQuery = !query || textMatch;
    const matchedSentiment = state.sentiment === "全部" || item.sentimentCategory === state.sentiment;
    const matchedLanguage = state.language === "全部" || item.language === state.language;
    return matchedQuery && matchedSentiment && matchedLanguage;
  });
}

function buildFilterChips(options, active, type) {
  return options
    .map(
      (option) => `
        <button class="filter-chip ${option === active ? "active" : ""}" data-filter-type="${type}" data-filter-value="${option}">
          ${escapeHtml(option)}
        </button>
      `
    )
    .join("");
}

function buildGalleryGrid(items) {
  return `
    <div class="gallery-grid">
      ${items
        .map(
          (record) => `
            <article class="gallery-card" data-open-id="${record.id}">
              ${buildPoster(record)}
              <div class="detail-tags" style="margin-top: 12px;">
                <span class="badge" style="background:${record.sentimentColor || '#ccc'};">${escapeHtml(record.sentimentLabel || '未知')}</span>
                <span class="language-badge">${(record.language || 'zh').toUpperCase()}</span>
              </div>
              <p class="gallery-meta" style="margin-top: 8px; font-size: 14px; color: #666;">
                 ${escapeHtml((record.description || record.originalText || "暂无描述").slice(0, 72))}
              </p>
            </article>
          `
        )
        .join("")}
    </div>
  `;
}

function buildEmpty(message) {
  return `
    <div class="empty-state">
      <h2>暂无内容</h2>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
}

function buildPagination(totalPages, currentPage) {
  const pages = [];
  const NEARBY_PAGES = 7; // 当前页前后各显示7页
  const SHOW_LAST = 3; // 始终显示最后三页

  // 如果总页数 <= 17，显示所有页码（14页范围 + 3页最后）
  if (totalPages <= NEARBY_PAGES * 2 + 3) {
    for (let i = 1; i <= totalPages; i++) {
      pages.push(`<button class="${i === currentPage ? "active" : ""}" data-page="${i}">${i}</button>`);
    }
    return pages.join("");
  }

  // 计算显示范围：当前页前后各10页
  let startPage = Math.max(1, currentPage - NEARBY_PAGES);
  let endPage = Math.min(totalPages - SHOW_LAST, currentPage + NEARBY_PAGES);

  // 如果起始页大于1，显示第一页和省略号
  if (startPage > 1) {
    pages.push(`<button class="${1 === currentPage ? "active" : ""}" data-page="1">1</button>`);
    if (startPage > 2) {
      pages.push(`<span class="ellipsis">...</span>`);
    }
  }

  // 显示当前页附近的页码
  for (let i = startPage; i <= endPage; i++) {
    pages.push(`<button class="${i === currentPage ? "active" : ""}" data-page="${i}">${i}</button>`);
  }

  // 添加省略号（如果中间有间隔）
  const lastStart = totalPages - SHOW_LAST + 1;
  if (endPage < lastStart - 1) {
    pages.push(`<span class="ellipsis">...</span>`);
  }

  // 显示最后三页
  for (let i = lastStart; i <= totalPages; i++) {
    pages.push(`<button class="${i === currentPage ? "active" : ""}" data-page="${i}">${i}</button>`);
  }

  return pages.join("");
}

function buildHome() {
  return `
    <section class="hero">
      <div>
        <span class="kicker">🧠 基于文本与情感极性的梗图检索</span>
        <h1>发现更懂语境的表情包</h1>
        <p>
          用原始文案、生成描述、深层含义和关键词做统一索引，支持按情绪、语种和语义快速筛选，
          适合课程展示、数据标注回看和梗图库检索。
        </p>
        <div class="hero-actions">
          <a class="pill-link primary" href="#/search">开始搜索</a>
          <a class="pill-link secondary" href="#/gallery">更多图片</a>
        </div>
        <div class="hero-stats">
          <div class="stat-card">
            <span class="stat-value">${dataset.total}</span>
            <span class="stat-label">已索引梗图</span>
          </div>
          <div class="stat-card">
            <span class="stat-value">${countByLanguage("zh")}</span>
            <span class="stat-label">中文样本</span>
          </div>
          <div class="stat-card">
            <span class="stat-value">${countByLanguage("en")}</span>
            <span class="stat-label">英文样本</span>
          </div>
        </div>
      </div>
      <div class="hero-visual" aria-hidden="true">
        <div class="floating-card">🙂</div>
        <div class="floating-card">😆</div>
        <div class="floating-card">🥹</div>
        <div class="floating-card">😼</div>
      </div>
    </section>

    <section class="section-block feature-grid">
      <article class="feature-card">
        <div class="feature-icon">🔎</div>
        <h2>智能搜索</h2>
        <p>同时检索梗图原文、自动生成描述、深层含义和关键词，不再只靠文件名翻找。</p>
      </article>
      <article class="feature-card">
        <div class="feature-icon">🗂️</div>
        <h2>更多图片</h2>
        <p>浏览完整图库，支持按情感极性与语种筛选，快速定位到目标样本。</p>
      </article>
      <article class="feature-card">
        <div class="feature-icon">🧾</div>
        <h2>研究友好</h2>
        <p>每个样本都保留提示词、情感标签、文本内容和生成结果，方便课程答辩展示。</p>
      </article>
    </section>
  `;
}

function buildSearchPage() {
  const results = filterItems();
  const topResults = results.slice(0, PAGE_SIZE);
  return `
    <section class="search-page">
      <div class="page-heading panel">
        <span class="kicker">✨ 搜索与解释一体化</span>
        <h1>表情包语义检索</h1>
        <p>输入关键词、梗图原文或情绪语义，输入完成后按回车或点击搜索按钮检索。</p>
      </div>

      <div class="search-layout">
        <aside class="panel">
          <div class="filter-section">
            <h3>情感极性</h3>
            <div class="filter-row">${buildFilterChips(["全部", ...dataset.categories], state.sentiment, "sentiment")}</div>
          </div>
          <div class="filter-section">
            <h3>语种</h3>
            <div class="filter-row">${buildFilterChips(["全部", "zh", "en"], state.language, "language")}</div>
          </div>
        </aside>

        <section class="search-panel">
          <div class="search-row" style="display:flex; gap:10px;">
            <label class="search-box" style="flex:1;">
              <span>🔍</span>
              <input id="search-input" type="text" placeholder="输入梗图文本、描述或关键词..." value="${escapeHtml(state.query)}" />
            </label>
            <button class="search-button" id="do-search" style="background:#1890ff; color:white;">搜索</button>
            <button class="search-button" id="clear-search" style="background:#f0f2f5; color:#333;">清空</button>
          </div>
          <div class="results-toolbar">
            <strong>共找到 ${results.length} 条结果</strong>
            <a class="ghost-button" href="#/gallery">浏览全部图片</a>
          </div>
          ${topResults.length ? buildGalleryGrid(topResults) : buildEmpty("没有匹配结果，试试换个关键词或放宽情感筛选。")}
        </section>
      </div>
    </section>
  `;
}

function buildGalleryPage() {
  const results = filterItems();
  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  if (state.page > totalPages) {
    state.page = totalPages;
  }
  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = results.slice(start, start + PAGE_SIZE);

  return `
    <section class="gallery-page">
      <div class="page-heading panel">
        <span class="kicker">🖼️ 全部表情包图库</span>
        <h1>更多图片</h1>
        <p>完整浏览所有样本，支持点击任意卡片进入详情页查看属性。</p>
      </div>
      <section class="search-panel">
        <div class="search-row" style="display:flex; gap:10px;">
          <label class="search-box" style="flex:1;">
            <span>🔍</span>
            <input id="search-input" type="text" placeholder="在图库中搜索..." value="${escapeHtml(state.query)}" />
          </label>
          <button class="search-button" id="do-search" style="background:#1890ff; color:white;">搜索</button>
          <button class="search-button" id="clear-search" style="background:#f0f2f5; color:#333;">重置</button>
        </div>
        <div class="results-toolbar">
          <strong>${results.length} 张表情包</strong>
          <div class="filter-row">
            ${buildFilterChips(["全部", ...dataset.categories], state.sentiment, "sentiment")}
            ${buildFilterChips(["全部", "zh", "en"], state.language, "language")}
          </div>
        </div>
        ${pageItems.length ? buildGalleryGrid(pageItems) : buildEmpty("当前筛选下没有图片。")}
        <div class="pager">
          ${buildPagination(totalPages, state.page)}
        </div>
      </section>
    </section>
  `;
}

function buildDetailPage() {
  const record = dataset.items.find((item) => item.id === state.selectedId);
  if (!record) {
    return `<section class="detail-page">${buildEmpty("没有找到对应的梗图记录，请返回图库重新选择。")}</section>`;
  }

  return `
    <section class="detail-page">
      <div class="results-toolbar">
        <a class="ghost-button" href="#/gallery">返回图库</a>
        <a class="ghost-button" href="#/home">返回首页</a>
      </div>
      <div class="detail-layout">
        <section class="detail-panel">
          ${buildPoster(record, true)}
        </section>
        <section class="detail-panel detail-info">
          <div class="detail-copy">
            <div class="detail-tags">
              <span class="badge" style="background:${record.sentimentColor};">${escapeHtml(record.sentimentLabel)}</span>
              <span class="language-badge">${record.language.toUpperCase()}</span>
            </div>
            <h2>${escapeHtml(record.imageName)}</h2>
            <p><strong>原始文本：</strong>${escapeHtml(record.originalText || "无")}</p>
          </div>
          <div class="detail-copy">
            <h3>梗图描述</h3>
            <p>${escapeHtml(record.description || "暂无描述")}</p>
          </div>
          <div class="detail-copy">
            <h3>梗图含义</h3>
            <p>${escapeHtml(record.meaning || "暂无含义解释")}</p>
          </div>
          <div class="detail-copy">
            <h3>关键词</h3>
            <div class="keyword-row">
              ${record.keywords.map((keyword) => `<span class="keyword">${escapeHtml(keyword)}</span>`).join("")}
            </div>
          </div>
          <div class="detail-copy">
            <h3>用于生成结果的指令模板</h3>
            <p>${escapeHtml(record.prompt)}</p>
          </div>
        </section>
      </div>
    </section>
  `;
}

function render() {
  if (state.route === "search") {
    app.innerHTML = buildSearchPage();
  } else if (state.route === "gallery") {
    app.innerHTML = buildGalleryPage();
  } else if (state.route === "detail") {
    app.innerHTML = buildDetailPage();
  } else {
    app.innerHTML = buildHome();
  }
  bindEvents();
  initLazyLoad();
}

let searchTimer = null; // 新增防抖计时器

function bindEvents() {
  const searchInput = document.getElementById("search-input");
  const doSearchBtn = document.getElementById("do-search");
  const clearBtn = document.getElementById("clear-search");

  const executeSearch = async () => {
    state.page = 1;
    if (!state.query.trim()) {
       state.searchResults = null;
       render();
       return;
    }

    try {
        const lang = state.language === "en" ? "en" : "zh"; 
        const res = await fetch(`http://39.105.131.140:8001/api/search?query=${encodeURIComponent(state.query)}&lang=${lang}`);
        const data = await res.json();
        
        // 👇 【核心修复 3】：通过物理“图片编号”强制配对，彻底杜绝串台！
        state.searchResults = data.items.map(aiItem => {
            const localItem = dataset.items.find(local => {
                if (!local.imageName || !aiItem.path) return false;
                
                // 暴力提取真实图片编号 (例如从 Image- (2460).jpg 提取出 "2460")
                const aiNumMatch = aiItem.path.match(/Image.*?(\d+)/i);
                const localNumMatch = local.imageName.match(/Image.*?(\d+)/i);

                if (aiNumMatch && localNumMatch) {
                    // 只要图片编号和语种对上了，就绝对是同一张图！
                    return aiNumMatch[1] === localNumMatch[1] && aiItem.language === local.language;
                }
                
                // 极端兜底匹配
                const cleanAi = aiItem.path.split('/').pop().split('.')[0].replace(/[^a-zA-Z0-9]/g, '');
                const cleanLocal = local.imageName.split('.')[0].replace(/[^a-zA-Z0-9]/g, '');
                return cleanAi === cleanLocal;
            });

            // 如果找到了这张图的本地数据，全面继承（最重要的是继承本地的 id ！）
            // 这样点击这层卡片时，传到详情页的 ID 才是正确的。
            if (localItem) {
                return { ...localItem, path: aiItem.path };
            }
            return aiItem;
        });

        render();
    } catch(e) {
        console.error("AI 搜索请求失败:", e);
        state.searchResults =[]; 
        render();
    }
  };

  if (searchInput) {
    searchInput.addEventListener("input", (event) => {
      state.query = event.target.value;
    });
    searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") executeSearch();
    });
  }

  if (doSearchBtn) {
    doSearchBtn.addEventListener("click", executeSearch);
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      state.query = "";
      state.sentiment = "全部";
      state.language = "全部";
      state.page = 1;
      state.searchResults = null; 
      render();
    });
  }

  document.querySelectorAll("[data-filter-type]").forEach((button) => {
    button.addEventListener("click", () => {
      const { filterType, filterValue } = button.dataset;
      state[filterType] = filterValue;
      state.page = 1;
      render();
    });
  });

  document.querySelectorAll("[data-open-id]").forEach((card) => {
    card.addEventListener("click", () => {
      updateHash(`#/detail/${card.dataset.openId}`);
    });
  });

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      state.page = Number(button.dataset.page);
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

// 懒加载图片功能
function initLazyLoad() {
  const lazyImages = document.querySelectorAll('img.lazy-image');
  
  const imageObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        const src = img.dataset.src;
        
        // 解析备用路径列表
        let backupUrls = [];
        if (img.dataset.backupSrcs) {
          try {
            backupUrls = JSON.parse(img.dataset.backupSrcs);
          } catch (e) {
            console.error('解析备用路径失败:', e);
          }
        }
        
        if (src) {
          // 创建加载函数，支持依次尝试多个备用路径
          const tryLoad = (urls, index = 0) => {
            if (index >= urls.length) {
              // 所有路径都失败，显示兜底方块
              img.style.display = 'none';
              img.nextElementSibling.style.display = 'grid';
              observer.unobserve(img);
              return;
            }
            
            const currentUrl = urls[index];
            img.src = currentUrl;
            img.onload = function() {
              img.classList.remove('lazy-image');
              observer.unobserve(img);
            };
            img.onerror = function() {
              // 尝试下一个备用路径
              tryLoad(urls, index + 1);
            };
          };
          
          // 首先尝试原图路径，然后尝试所有备用路径
          tryLoad([src, ...backupUrls]);
        }
      }
    });
  }, {
    rootMargin: '50px',
    threshold: 0.1
  });
  
  lazyImages.forEach(img => {
    imageObserver.observe(img);
  });
}

window.addEventListener("hashchange", syncRoute);
syncRoute();