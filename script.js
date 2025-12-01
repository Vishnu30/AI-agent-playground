// BIK.ai – AI Agent Playground (static concept demo)
// Vanilla JS only, no external APIs. Safe to run locally or on GitHub Pages.

const STORAGE_KEY = "bik_ai_playground_catalog_v1";

// Utility helpers
const uid = () => Math.random().toString(36).slice(2);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const formatPrice = (value) => "₹" + value.toLocaleString("en-IN");

// Simple entity parsing
const extractOrderId = (text) => {
  const m = text.match(/#?(\d{4,6})/);
  return m ? m[1] : null;
};

const extractPriceRange = (text) => {
  const under = text.match(/under\s*(\d+)/i);
  const below = text.match(/below\s*(\d+)/i);
  if (under || below) return { type: "max", value: parseInt((under || below)[1], 10) };
  const between = text.match(/(between|from)\s*(\d+)\s*(and|to)\s*(\d+)/i);
  if (between)
    return {
      type: "between",
      min: parseInt(between[2], 10),
      max: parseInt(between[4], 10),
    };
  return null;
};

const extractSize = (text) => {
  const sizeMatch = text.match(/size\s*([xsmlXL\d]+)/i);
  if (sizeMatch) return sizeMatch[1].toUpperCase();
  return null;
};

const extractColor = (text) => {
  const colors = ["black", "white", "blue", "red", "green", "beige", "brown", "pink"];
  const lowered = text.toLowerCase();
  for (const c of colors) {
    if (lowered.includes(c)) return c;
  }
  return null;
};

// Sample demo data
const defaultCatalog = [
  {
    id: "p1",
    name: "AeroFlex Running Sneakers",
    price: 2199,
    tags: ["shoes", "sports", "unisex"],
    color: "black",
  },
  {
    id: "p2",
    name: "CloudSoft Oversized Hoodie",
    price: 1499,
    tags: ["hoodie", "winter", "unisex"],
    color: "blue",
  },
  {
    id: "p3",
    name: "GlowFix Vitamin C Serum",
    price: 799,
    tags: ["skincare", "serum", "beauty"],
    color: null,
  },
  {
    id: "p4",
    name: "Everyday Flex Chinos",
    price: 1299,
    tags: ["bottom", "chinos", "men"],
    color: "beige",
  },
  {
    id: "p5",
    name: "BreezeWalk Everyday Sneakers",
    price: 1899,
    tags: ["shoes", "casual", "unisex"],
    color: "white",
  },
  {
    id: "p6",
    name: "NightRun Reflective Jacket",
    price: 2599,
    tags: ["jacket", "sports", "winter"],
    color: "black",
  },
  {
    id: "p7",
    name: "DailyHydra Gel Moisturiser",
    price: 599,
    tags: ["skincare", "moisturiser", "beauty"],
    color: null,
  },
  {
    id: "p8",
    name: "Commuter Laptop Backpack",
    price: 1699,
    tags: ["bag", "commuter", "unisex"],
    color: "brown",
  },
];

const defaultOrders = [
  {
    orderId: "2411",
    status: "out_for_delivery",
    eta: "Thu, 5 Dec",
    items: ["CloudSoft Oversized Hoodie"],
  },
  {
    orderId: "2387",
    status: "delivered",
    eta: "Mon, 2 Dec",
    items: ["GlowFix Vitamin C Serum"],
  },
];

const loadCatalog = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultCatalog;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) return defaultCatalog;
    return parsed;
  } catch (e) {
    return defaultCatalog;
  }
};

const saveCatalog = (catalog) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(catalog));
  } catch (e) {}
};

// Tone variants for AI
const TONES = {
  friendly: {
    id: "friendly",
    label: "Friendly",
    emoji: "🙂",
  },
  formal: {
    id: "formal",
    label: "Formal",
    emoji: "🧑🏻‍💼",
  },
  genz: {
    id: "genz",
    label: "Gen Z+",
    emoji: "⚡",
  },
};

// Global state
let state = {
  view: "playground", // playground | home (reserved) – we keep playground only for now
  catalog: loadCatalog(),
  orders: defaultOrders,
  tone: "friendly",
  chat: [],
  typing: false,
  debug: {
    intent: "welcome",
    agent: "Product Discovery Agent",
    confidence: 0.92,
    entities: {},
    explanation: "Greeting and opening context to start the conversation.",
  },
  toast: null,
};

// Toast helper
const setToast = (message) => {
  state.toast = { id: uid(), message };
  render();
  setTimeout(() => {
    const el = document.querySelector(".toast");
    if (el) el.remove();
    state.toast = null;
  }, 2600);
};

// Intent detection
const detectIntent = (text, catalog) => {
  const lower = text.toLowerCase();
  const entities = {};

  const orderId = extractOrderId(text);
  if (orderId) entities.orderId = orderId;

  const priceRange = extractPriceRange(text);
  if (priceRange) entities.priceRange = priceRange;

  const size = extractSize(text);
  if (size) entities.size = size;

  const color = extractColor(text);
  if (color) entities.color = color;

  // product match
  let productMatch = null;
  for (const p of catalog) {
    if (lower.includes(p.name.toLowerCase().split(" ")[0])) {
      productMatch = p;
      break;
    }
  }
  if (productMatch) entities.product = productMatch;

  // Determine intent
  let intent = "unknown";
  let agent = "Fallback & Smalltalk Agent";
  let confidence = 0.4;

  const rules = [];

  if (/where.*order|track.*order|status.*order|when.*deliver|delivery status/i.test(text)) {
    intent = "order_status";
    agent = "Order Support Agent";
    confidence = 0.9;
    rules.push("Found order / delivery keywords.");
  }

  if (/refund|return|exchange|replace/i.test(text)) {
    intent = "refund_or_exchange";
    agent = "Order Support Agent";
    confidence = 0.88;
    rules.push("Refund / exchange keywords.");
  }

  if (/recommend|suggest|what.*buy|looking for|show me/i.test(text)) {
    intent = "product_recommendation";
    agent = "Product Discovery Agent";
    confidence = 0.86;
    rules.push("Product discovery keywords.");
  }

  if (/size|fit|large|small|medium|xl\b/i.test(text)) {
    intent = "size_query";
    agent = "Product Discovery Agent";
    confidence = Math.max(confidence, 0.78);
    rules.push("Sizing keywords.");
  }

  if (/shipping|deliver to|pincode|cod available|free shipping/i.test(text)) {
    intent = "shipping_policy";
    agent = "Policy & FAQ Agent";
    confidence = 0.8;
    rules.push("Shipping keywords.");
  }

  if (/discount|coupon|offer|sale|promo/i.test(text)) {
    intent = "discount_query";
    agent = "Policy & FAQ Agent";
    confidence = 0.8;
    rules.push("Discount keywords.");
  }

  if (/hello|hi\b|hey|good morning|good evening/i.test(lower)) {
    intent = "greeting";
    agent = "Smalltalk Agent";
    confidence = Math.max(confidence, 0.85);
    rules.push("Greeting tokens.");
  }

  if (/thank you|thanks|that helps|great/i.test(lower)) {
    intent = "gratitude";
    agent = "Smalltalk Agent";
    confidence = Math.max(confidence, 0.83);
    rules.push("Gratitude tokens.");
  }

  if (/angry|bad service|terrible|hate|frustrated|complain/i.test(lower)) {
    intent = "complaint";
    agent = "Order Support Agent";
    confidence = 0.9;
    rules.push("Complaint / frustration tokens.");
  }

  // adjust for unknown
  if (intent === "unknown" && rules.length === 0) {
    if (lower.length < 4) {
      confidence = 0.3;
    } else {
      confidence = 0.5;
    }
  }

  const explanation =
    rules.length > 0
      ? rules.join(" ")
      : "Could not match any strong patterns, falling back to safe clarification.";

  return {
    intent,
    agent,
    confidence,
    entities,
    explanation,
  };
};

// Response generation
const responseFor = (analysis, text, state) => {
  const { intent, agent, entities } = analysis;
  const tone = state.tone;
  const catalog = state.catalog;
  const orders = state.orders;

  const wrapTone = (base) => {
    if (tone === "formal") {
      return (
        "Hello. " +
        base
          .replace("Hey", "Hello")
          .replace("Hi", "Hello")
          .replace("don’t", "do not")
          .replace("don't", "do not")
          .replace("can't", "cannot")
          .replace("can’t", "cannot")
      );
    }
    if (tone === "genz") {
      return base + " (low-key this setup is fire 🔥)";
    }
    // friendly default
    return base + " 😊";
  };

  // Intent handlers
  if (intent === "greeting") {
    return {
      text: wrapTone(
        "Hey! I’m your AI support agent from a demo BIK.ai store. I can help with order tracking, recommendations, refunds, and quick FAQs."
      ),
      products: null,
      quickReplies: [
        "Where is my order #2411?",
        "Show me hoodies under 1500",
        "Do you have free shipping?",
      ],
    };
  }

  if (intent === "order_status") {
    const orderId = entities.orderId || "2411";
    const order = orders.find((o) => o.orderId === orderId) || orders[0];
    let statusLine = "";
    if (order.status === "out_for_delivery") {
      statusLine = `Your order #${order.orderId} is out for delivery. Expected delivery: ${order.eta}.`;
    } else if (order.status === "delivered") {
      statusLine = `Your order #${order.orderId} was delivered on ${order.eta}.`;
    } else {
      statusLine = `I found your order #${order.orderId}. Current status: ${order.status}.`;
    }

    return {
      text: wrapTone(
        statusLine +
          " If anything looks off, I can help you raise a return or connect you to a human agent."
      ),
      products: null,
      quickReplies: ["Raise a return", "I got the wrong item", "All good, thanks!"],
    };
  }

  if (intent === "refund_or_exchange") {
    return {
      text: wrapTone(
        "I can help with refunds and exchanges. For most items, you can raise a return within 7 days of delivery as long as tags are intact."
      ),
      products: null,
      quickReplies: [
        "Start a return for order #2387",
        "What cannot be returned?",
        "Talk to a human agent",
      ],
    };
  }

  if (intent === "product_recommendation" || intent === "size_query") {
    let filtered = [...catalog];
    if (entities.priceRange) {
      if (entities.priceRange.type === "max") {
        filtered = filtered.filter((p) => p.price <= entities.priceRange.value);
      } else {
        filtered = filtered.filter(
          (p) =>
            p.price >= entities.priceRange.min && p.price <= entities.priceRange.max
        );
      }
    }
    if (entities.color) {
      filtered = filtered.filter(
        (p) => p.color && p.color.toLowerCase() === entities.color
      );
    }
    if (entities.product) {
      const baseTag = entities.product.tags[0];
      filtered = filtered.filter((p) => p.tags.includes(baseTag));
    }
    if (!filtered.length) filtered = catalog.slice(0, 2);

    const lines = [];
    lines.push(
      wrapTone(
        "Here are a couple of options that match what you're looking for from this demo store."
      )
    );
    if (entities.priceRange) {
      if (entities.priceRange.type === "max") {
        lines.push(
          `I’ve kept everything under ${formatPrice(entities.priceRange.value)}.`
        );
      } else {
        lines.push(
          `These sit between ${formatPrice(
            entities.priceRange.min
          )} and ${formatPrice(entities.priceRange.max)}.`
        );
      }
    }
    if (entities.size) {
      lines.push(`All recommended items are available in size ${entities.size}.`);
    }

    return {
      text: lines.join(" "),
      products: filtered,
      quickReplies: [
        "Anything more premium?",
        "Show something cheaper",
        "What’s your return policy?",
      ],
    };
  }

  if (intent === "shipping_policy") {
    return {
      text: wrapTone(
        "We typically ship within 24–48 hours. Standard delivery takes 3–6 business days depending on your pincode. Shipping is free above ₹999 and COD is available in most locations."
      ),
      products: null,
      quickReplies: [
        "Do you ship to Bangalore?",
        "Is COD available for sneakers?",
        "What if my order is delayed?",
      ],
    };
  }

  if (intent === "discount_query") {
    return {
      text: wrapTone(
        "Right now in this demo store, we simulate a flat 10% off on prepaid orders and extra 5% on carts above ₹2500. In a real BIK.ai setup, I’d also surface personalised offers based on your past purchases."
      ),
      products: null,
      quickReplies: [
        "Apply best offer to my cart",
        "Show me budget options",
        "How do prepaid discounts work?",
      ],
    };
  }

  if (intent === "complaint") {
    return {
      text: wrapTone(
        "I’m really sorry this hasn’t been smooth. I can log a priority ticket with our human support team and share a resolution timeline, or start a return right away."
      ),
      products: null,
      quickReplies: [
        "Start a return for my last order",
        "Talk to a human agent",
        "Share escalation email",
      ],
    };
  }

  if (intent === "gratitude") {
    return {
      text: wrapTone("Happy to help! If you need anything else, just type it here."),
      products: null,
      quickReplies: [
        "Recommend me something new",
        "Where is my order #2411?",
        "That's all for now",
      ],
    };
  }

  // Unknown / fallback
  return {
    text: wrapTone(
      "I couldn’t fully understand that, but I can help with order tracking, recommendations, returns and FAQs. Could you rephrase it or pick a quick option below?"
    ),
    products: null,
    quickReplies: [
      "Where is my order #2411?",
      "Show skincare under 1000",
      "Explain your return policy",
    ],
  };
};

// Initial chat
const initialChat = () => [
  {
    id: uid(),
    from: "ai",
    text:
      "Hey, I’m a simulated BIK.ai support agent plugged into a demo ecommerce store. Ask me about orders, recommendations, shipping, returns or discounts.",
    meta: {
      agent: "Product Discovery Agent",
      intent: "welcome",
      confidence: 0.95,
    },
    products: null,
    quickReplies: [
      "Where is my order #2411?",
      "Show me hoodies under 1500",
      "What is your return policy?",
    ],
    ts: new Date().toISOString(),
  },
];

// Rendering
const renderAppShell = (content) => {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="app-shell">
      <header class="app-header">
        <div class="app-header-left">
          <div class="brand-mark">BIK</div>
          <div class="brand-text">
            <div class="brand-text-kicker">AI agent playground</div>
            <div class="brand-text-main">
              Conversational demo
              <span class="brand-pill">static · concept</span>
            </div>
          </div>
        </div>
        <div class="app-header-right">
          <div class="pill">
            <span class="pill-dot"></span>
            No backend · All in your browser
          </div>
          <div class="avatar-pill">
            <div class="avatar-circle">🧑🏻‍💻</div>
            <div style="display:flex;flex-direction:column;gap:1px;">
              <span style="font-size:12px;">You</span>
              <span style="font-size:10px;color:var(--text-soft);">PM candidate · Growth</span>
            </div>
          </div>
        </div>
      </header>
      <div class="app-main">
        <aside class="app-sidebar">
          <div style="width:100%;">
            <div class="nav-group-label">Playground modes</div>
            <div class="nav-group">
              <div class="nav-item nav-item-active">
                <div class="nav-item-icon">💬</div>
                <div>
                  <div>AI chat & reasoning</div>
                  <div style="font-size:10px;color:var(--text-soft);">Order + product + policy brain</div>
                </div>
              </div>
            </div>

            <div class="nav-group-label" style="margin-top:10px;">Tone of voice</div>
            <div class="nav-group" id="toneSelector">
              ${Object.values(TONES)
                .map(
                  (t) => `
                <div class="nav-item ${state.tone === t.id ? "nav-item-active" : ""}" data-tone="${t.id}">
                  <div class="nav-item-icon">${t.emoji}</div>
                  <div>${t.label}</div>
                </div>
              `
                )
                .join("")}
            </div>

            <div class="nav-group-label" style="margin-top:10px;">Preset scenarios</div>
            <div class="nav-group" id="scenarioList">
              <div class="nav-item" data-scenario="wismo">
                <div class="nav-item-icon">📦</div>
                <div>“Where is my order?”</div>
              </div>
              <div class="nav-item" data-scenario="budgetReco">
                <div class="nav-item-icon">🛒</div>
                <div>Budget product recommendations</div>
              </div>
              <div class="nav-item" data-scenario="angry">
                <div class="nav-item-icon">😤</div>
                <div>Angry customer escalation</div>
              </div>
              <div class="nav-item" data-scenario="discount">
                <div class="nav-item-icon">🎁</div>
                <div>Discount & offers query</div>
              </div>
            </div>
          </div>
          <div class="sidebar-footer">
            This playground is fully static.<br/>
            All “AI” is deterministic logic in JS<br/>
            to showcase how BIK.ai’s agent<br/>
            could feel in production.
          </div>
        </aside>
        <main class="app-content">
          ${content}
        </main>
      </div>
      ${
        state.toast
          ? `<div class="toast"><span>✅</span><span>${state.toast.message}</span></div>`
          : ""
      }
    </div>
  `;

  // tone selectors
  document.querySelectorAll("[data-tone]").forEach((el) => {
    el.addEventListener("click", () => {
      state.tone = el.getAttribute("data-tone");
      setToast("Updated AI tone to " + state.tone);
      render();
    });
  });

  // scenarios
  document.querySelectorAll("[data-scenario]").forEach((el) => {
    el.addEventListener("click", () => {
      const s = el.getAttribute("data-scenario");
      let msg = "";
      if (s === "wismo") msg = "Where is my order #2411?";
      else if (s === "budgetReco")
        msg = "Can you recommend a hoodie under 1500?";
      else if (s === "sizeHelp")
        msg = "I’m not sure which size hoodie to buy. Can you help with sizing?";
      else if (s === "shippingDelay")
        msg = "My order is delayed. It was supposed to arrive two days ago.";
      else if (s === "wrongProduct")
        msg = "I received the wrong product in my last order. What can we do?";
      else if (s === "angry")
        msg =
          "I’m really unhappy with my last order. The product quality was terrible and I want to complain.";
      else if (s === "discount")
        msg = "Any discount or coupon I can use right now?";
      if (msg) handleUserMessage(msg);
    });
  });
};

// Main playground view
const renderPlayground = () => {
  const catalog = state.catalog;
  const goals = {
    automated: 78,
    coverage: 64,
  };

  const debug = state.debug;

  const content = `
    <section class="hero">
      <div class="hero-left">
        <div class="hero-kicker">Growth & AI adoption</div>
        <div class="hero-title">See how an AI agent would handle your store in 2 minutes.</div>
        <div class="hero-subtitle">
          This is a fully client-side simulation of a BIK.ai support agent – intent detection, entity extraction, multi-agent routing and a live reasoning panel.
        </div>
      </div>
      <div class="hero-right">
        <div class="hero-metric">
          <span>Simulated automation</span>
          <strong>${goals.automated}% chats</strong>
          <span>could be auto-resolved with current flows.</span>
        </div>
        <div class="hero-metric">
          <span>FAQ coverage</span>
          <strong>${goals.coverage}% intents</strong>
          <span>mapped to at least one knowledge surface.</span>
        </div>
        <div class="hero-actions">
          <button class="button-primary" id="btnStartChat"><span class="icon">▶</span><span>Start fresh conversation</span></button>
          <button class="button-ghost" id="btnUseSample">Use sample ecommerce catalog</button>
        </div>
      </div>
    </section>

    <section class="grid-main">
      <div>
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">AI conversation</div>
              <div class="card-subtitle">Agent routing · intents · dynamic quick replies</div>
            </div>
          </div>
          <div class="chat-shell">
            <div class="chat-header">
              <div class="chat-header-left">
                <div class="chat-avatar">🤖</div>
                <div class="chat-header-meta">
                  <span>BIK.ai Demo Agent</span>
                  <span>Connected to a mock D2C store · WhatsApp-style</span>
                </div>
              </div>
              <div class="chat-status-pill">
                <span class="chat-status-pill-dot"></span>
                Live simulation
              </div>
            </div>
            <div class="chat-body" id="chatBody">
              ${state.chat
                .map((m) => {
                  const fromUser = m.from === "user";
                  const bubbleClass = fromUser ? "chat-bubble user" : "chat-bubble ai";
                  const rowClass = fromUser ? "chat-message-row user" : "chat-message-row ai";
                  const meta =
                    !fromUser && m.meta
                      ? `<div class="chat-bubble-meta">
                          <span class="chat-bubble-tag">${m.meta.agent}</span>
                          <span class="chat-bubble-tag">${m.meta.intent}</span>
                          <span>${Math.round(m.meta.confidence * 100)}% confidence</span>
                        </div>`
                      : "";
                  const products =
                    !fromUser && m.products
                      ? `<div class="chat-products">
                          ${m.products
                            .map(
                              (p) => `
                              <div class="chat-product-card">
                                <div class="chat-product-name">${p.name}</div>
                                <div>${formatPrice(p.price)}</div>
                                <div style="font-size:9px;color:var(--text-soft);margin-top:2px;">
                                  ${p.tags.join(" · ")}
                                </div>
                              </div>
                            `
                            )
                            .join("")}
                         </div>`
                      : "";
                  const quickReplies =
                    !fromUser && m.quickReplies
                      ? `<div class="chat-quick-replies">
                          ${m.quickReplies
                            .map(
                              (q) =>
                                `<div class="chip chip-soft" data-quick="${q.replace(/"/g, "&quot;")}">${q}</div>`
                            )
                            .join("")}
                         </div>`
                      : "";

                  return `
                    <div class="${rowClass}">
                      <div class="${bubbleClass}">
                        <div>${m.text}</div>
                        ${meta}
                        ${products}
                        ${quickReplies}
                      </div>
                    </div>
                  `;
                })
                .join("")}
              ${
                state.typing
                  ? `<div class="chat-message-row ai">
                       <div class="chat-bubble ai">
                         <div class="chat-typing">Agent is typing…</div>
                       </div>
                     </div>`
                  : ""
              }
            </div>
            <div class="chat-footer">
              <div class="chat-input-row">
                <input class="input" id="chatInput" placeholder="Ask about orders, products, refunds, offers… (all simulated)" />
                <button class="chat-send-btn" id="chatSend">➤</button>
              </div>
              <div class="chat-quick-replies" id="chatStarterChips">
                <div class="chip" data-quick="Where is my order #2411?">Where is my order #2411?</div>
                <div class="chip" data-quick="Show me sneakers under 2000">Show me sneakers under 2000</div>
                <div class="chip" data-quick="What is your return policy?">What is your return policy?</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">AI reasoning panel</div>
              <div class="card-subtitle">Exactly what this agent “thinks” about your last message</div>
            </div>
          </div>
          <div class="debug-panel">
            <div class="debug-row">
              <div class="debug-label">Detected intent</div>
              <div class="debug-value-strong">${debug.intent}</div>
            </div>
            <div class="debug-row">
              <div class="debug-label">Routed to agent</div>
              <div class="debug-value-strong">${debug.agent}</div>
            </div>
            <div class="debug-row">
              <div class="debug-label">Tone</div>
              <div class="debug-value-strong">${state.tone}</div>
            </div>
            <div class="debug-row">
              <div class="debug-label">Confidence</div>
              <div>${Math.round(debug.confidence * 100)}%</div>
            </div>
            <div class="debug-confidence-bar">
              <div class="debug-confidence-fill" style="width:${clamp(
                Math.round(debug.confidence * 100),
                5,
                100
              )}%"></div>
            </div>
            <div class="debug-label" style="margin-top:4px;">Entities understood</div>
            <div class="debug-tags">
              ${
                Object.keys(debug.entities || {}).length === 0
                  ? '<span class="debug-tag">None detected</span>'
                  : Object.entries(debug.entities)
                      .map(
                        ([k, v]) =>
                          `<span class="debug-tag">${k}: ${
                            typeof v === "object" ? JSON.stringify(v) : v
                          }</span>`
                      )
                      .join("")
              }
            </div>
            <div class="debug-label" style="margin-top:4px;">Why this decision?</div>
            <div style="font-size:11px;">${debug.explanation}</div>
          </div>
        </div>

        <div style="height:8px;"></div>

        <div class="catalog-grid">
          <div class="catalog-list">
            <div class="card-header" style="padding:0 0 4px;">
              <div>
                <div class="card-title">Current demo catalog</div>
                <div class="card-subtitle">What the AI uses for recommendations</div>
              </div>
            </div>
            ${catalog
              .map(
                (p) => `
              <div class="catalog-item">
                <div>
                  <div>${p.name}</div>
                  <div class="catalog-item-tags">${p.tags.join(
                    " · "
                  )}${p.color ? " · " + p.color : ""}</div>
                </div>
                <div>${formatPrice(p.price)}</div>
              </div>
            `
              )
              .join("")}
          </div>
          <div class="catalog-form">
            <div class="card-header" style="padding:0 0 4px;">
              <div>
                <div class="card-title">Add a product (demo only)</div>
                <div class="card-subtitle">Simulate your own SKU in this playground</div>
              </div>
            </div>
            <div class="form-row">
              <label class="form-label">Name</label>
              <input class="input-sm" id="prodName" placeholder="e.g. Comfy fleece jacket" />
            </div>
            <div class="form-row">
              <label class="form-label">Price (₹)</label>
              <input class="input-sm" id="prodPrice" type="number" min="0" placeholder="e.g. 1799" />
            </div>
            <div class="form-row">
              <label class="form-label">Tags (comma separated)</label>
              <input class="input-sm" id="prodTags" placeholder="hoodie, winter, unisex" />
            </div>
            <div class="form-row">
              <label class="form-label">Color (optional)</label>
              <input class="input-sm" id="prodColor" placeholder="black, beige, blue…" />
            </div>
            <div class="button-row">
              <button class="button-secondary" id="btnClearCatalog">Reset to sample catalog</button>
              <button class="button-primary" id="btnAddProduct"><span class="icon">➕</span>Add product</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;

  renderAppShell(content);

  // attach chat handlers
  const chatBody = document.getElementById("chatBody");
  if (chatBody) chatBody.scrollTop = chatBody.scrollHeight;

  const send = () => {
    const input = document.getElementById("chatInput");
    if (!input) return;
    const value = input.value.trim();
    if (!value) return;
    input.value = "";
    handleUserMessage(value);
  };

  const inputEl = document.getElementById("chatInput");
  if (inputEl) {
    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        send();
      }
    });
  }

  const sendBtn = document.getElementById("chatSend");
  if (sendBtn) sendBtn.addEventListener("click", send);

  document.querySelectorAll("[data-quick]").forEach((el) => {
    el.addEventListener("click", () => {
      const q = el.getAttribute("data-quick");
      if (q) handleUserMessage(q);
    });
  });

  const btnStartChat = document.getElementById("btnStartChat");
  if (btnStartChat) {
    btnStartChat.addEventListener("click", () => {
      state.chat = initialChat();
      setToast("Started a fresh simulated conversation.");
      render();
    });
  }

  const btnUseSample = document.getElementById("btnUseSample");
  if (btnUseSample) {
    btnUseSample.addEventListener("click", () => {
      state.catalog = defaultCatalog.slice();
      saveCatalog(state.catalog);
      setToast("Reloaded sample ecommerce catalog.");
      render();
    });
  }

  const btnAddProduct = document.getElementById("btnAddProduct");
  if (btnAddProduct) {
    btnAddProduct.addEventListener("click", () => {
      const name = document.getElementById("prodName").value.trim();
      const priceVal = document.getElementById("prodPrice").value.trim();
      const tagsRaw = document.getElementById("prodTags").value.trim();
      const color = document.getElementById("prodColor").value.trim();

      if (!name || !priceVal || !tagsRaw) {
        setToast("Name, price and at least one tag are needed.");
        return;
      }
      const price = parseInt(priceVal, 10);
      if (!price || price <= 0) {
        setToast("Price should be a positive number.");
        return;
      }

      const tags = tagsRaw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      state.catalog.push({
        id: "p" + uid(),
        name,
        price,
        tags,
        color: color || null,
      });
      saveCatalog(state.catalog);
      setToast("Added product to this demo catalog.");
      render();
    });
  }

  const btnClearCatalog = document.getElementById("btnClearCatalog");
  if (btnClearCatalog) {
    btnClearCatalog.addEventListener("click", () => {
      state.catalog = defaultCatalog.slice();
      saveCatalog(state.catalog);
      setToast("Reset catalog to default demo products.");
      render();
    });
  }
};

// User message handler
const handleUserMessage = (text) => {
  // push user message
  state.chat.push({
    id: uid(),
    from: "user",
    text,
    meta: null,
    products: null,
    quickReplies: null,
    ts: new Date().toISOString(),
  });
  state.typing = true;
  render();

  // small delay to simulate thinking
  setTimeout(() => {
    const analysis = detectIntent(text, state.catalog);
    const reply = responseFor(analysis, text, state);

    const aiMessage = {
      id: uid(),
      from: "ai",
      text: reply.text,
      meta: {
        agent: analysis.agent,
        intent: analysis.intent,
        confidence: analysis.confidence,
      },
      products: reply.products,
      quickReplies: reply.quickReplies,
      ts: new Date().toISOString(),
    };

    state.chat.push(aiMessage);
    state.typing = false;
    state.debug = analysis;
    render();
  }, 550);
};

// Render switch
const render = () => {
  if (!state.chat.length) {
    state.chat = initialChat();
  }
  renderPlayground();
};

document.addEventListener("DOMContentLoaded", () => {
  render();
});
