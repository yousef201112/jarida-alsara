/* news.js — إدارة الجرنال اليومي والأرشيف ومحرر الأخبار */

(function (global) {
  "use strict";

  const STORAGE_KEY = "jarida_news_v1";

  const DAILY_POOL = [
    {
      category: "عاجل",
      title: "حالة استنفار في المقهى: اختفاء الشاي بالنعناع قبل بدء الجولة",
      author: "مراسل الحارة",
      body: "رصدت عدسة الجريدة تجمهر عدد من اللاعبين حول إبريق الشاي قبل انطلاق تحدي الرسم، وسط اتهامات متبادلة بأن الرسام شرب الكوب أثناء التفكير في الكلمة السرية.",
      quote: "لا رسم بلا شاي، ولا تخمين بلا تركيز!",
    },
    {
      category: "طرائف",
      title: "فنان يكتشف أن القط الذي رسمه ظنّه الجميع غسالة أطباق",
      author: "قسم الفنون",
      body: "شهدت جولة الأمس لحظة درامية حين رسم أحد المتسابقين قطة بشارب طويل، فكتب ثلاثة لاعبين أن الرسمة تمثل مركبة فضائية. اللجنة تطالب بتكبير شاشة الرسم فوراً.",
      quote: "الخطوط واضحة.. العيب في الخيال!",
    },
    {
      category: "تحدي ألعاب",
      title: "افتتاح ركن التسالي: 10 ألعاب جماعية في انتظار الشلة",
      author: "هيئة التحرير",
      body: "تعلن الجريدة عن إطلاق النسخة التفاعلية الجديدة: يمكنك الآن جمع أصحابك بكود من 4 حروف فقط، والبدء بلعبة ارسم وخمّن مع ميزات التكبير والملء السريع.",
      quote: "كود واحد يجمع الشلة كلها.",
    },
    {
      category: "حكاية اليوم",
      title: "لغز الكلمة السرية: لماذا يكتب الجميع «بطيخة» عند الحيرة؟",
      author: "أبو نظارة",
      body: "أظهرت إحصائية غير رسمية أن 40% من التخمينات العشوائية في آخر 5 ثوانٍ تنتهي بكلمة بطيخة أو شمسية، حتى لو كانت الرسمة تشبه القطار.",
      quote: "البطيخة حل كل الأزمات الفنية.",
    },
    {
      category: "رياضة",
      title: "رقم قياسي جديد: تخمين صحيح في ثانيتين قبل اكتمال الدائرة",
      author: "المعلق السريع",
      body: "سجل أحد اللاعبين أسرع نقطة في تاريخ الجريدة بعد أن خمّن كلمة «ساعة» بمجرد رسم الدائرة الأولى، مما أثار دهشة الرسام نفسه.",
      quote: "السرعة نصف المكسب!",
    },
    {
      category: "عاجل",
      title: "تحذير مهم: إغلاق صفحة صانع الغرفة يغلق المطبعة فوراً",
      author: "رئيس التحرير",
      body: "تذكّر الجريدة قراءها الكرام أن جهاز منشئ الغرفة هو المطبعة الرئيسية للجلسة، لذا يُنصح بترك الشاشة مفتوحة طوال فترة اللعب.",
      quote: "المضيف هو عمود الخيمة.",
    },
  ];

  function todayKey(d) {
    const dt = d || new Date();
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const day = String(dt.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function issueNumber() {
    const start = new Date(2026, 0, 1).getTime();
    const now = new Date().setHours(0, 0, 0, 0);
    return Math.max(1, Math.floor((now - start) / 86400000) + 101);
  }

  function formatArabicDate(d) {
    try {
      return new Intl.DateTimeFormat("ar-EG", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(d || new Date());
    } catch (_) {
      return todayKey(d);
    }
  }

  function daySeed(key) {
    let h = 0;
    for (let i = 0; i < key.length; i++) {
      h = (h * 31 + key.charCodeAt(i)) >>> 0;
    }
    return h;
  }

  function defaultArticlesForToday() {
    const key = todayKey();
    const seed = daySeed(key);
    const picked = [];
    for (let i = 0; i < 3; i++) {
      const item = DAILY_POOL[(seed + i * 2) % DAILY_POOL.length];
      picked.push({
        id: "seed-" + key + "-" + i,
        dayKey: key,
        timeLabel: "طبعة الصباح",
        category: item.category,
        title: item.title,
        author: item.author,
        body: item.body,
        quote: item.quote,
        media: "",
        isLead: i === 0,
        isDefault: true,
      });
    }
    return picked;
  }

  function loadUserArticles() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveUserArticles(list) {
    try {
      // احتفظ بآخر 40 خبر عشان المساحة
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
    } catch (e) {
      console.warn("[news] storage full", e);
    }
  }

  function addArticle(article) {
    const list = loadUserArticles();
    const clean = {
      id: article.id || "n-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      dayKey: article.dayKey || todayKey(),
      timeLabel:
        article.timeLabel ||
        new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
      category: String(article.category || "طرائف").slice(0, 24),
      title: String(article.title || "").trim().slice(0, 110),
      author: String(article.author || "مراسل مجهول").trim().slice(0, 40),
      body: String(article.body || "").trim().slice(0, 900),
      quote: String(article.quote || "").trim().slice(0, 140),
      media: typeof article.media === "string" ? article.media : "",
      isLead: false,
      isDefault: false,
    };
    if (!clean.title || !clean.body) return null;
    if (!list.some((x) => x.id === clean.id)) {
      list.unshift(clean);
      saveUserArticles(list);
    }
    return clean;
  }

  function getArticles(mode, category) {
    const today = todayKey();
    const userList = loadUserArticles();
    let list;
    if (mode === "archive") {
      list = userList.filter((a) => a.dayKey !== today);
    } else {
      const todayUser = userList.filter((a) => a.dayKey === today);
      list = todayUser.concat(defaultArticlesForToday());
    }
    if (category && category !== "الكل") {
      list = list.filter((a) => a.category === category);
    }
    return list;
  }

  // ضغط صورة مرفوعة لتبقى خفيفة للمشاركة والحفظ
  function compressImageFile(file, maxW) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("صيغة الصورة غير مدعومة"));
        img.onload = () => {
          const limit = maxW || 520;
          const scale = img.width > limit ? limit / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#fffaf0";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL("image/jpeg", 0.72));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  global.NewsStore = {
    todayKey,
    issueNumber,
    formatArabicDate,
    getArticles,
    addArticle,
    compressImageFile,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
