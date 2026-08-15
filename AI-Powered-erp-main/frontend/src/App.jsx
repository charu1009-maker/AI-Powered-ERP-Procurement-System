import { useEffect, useMemo, useState } from "react";
import { api } from "./api";

const initialVendorRegister = { name: "", password: "", domain: "", company_email: "", location: "", catalog_keywords: "" };
const initialCompanyRegister = { company_name: "", email: "", password: "", industry: "" };
const initialVendorLogin = { vendor_id: "", password: "" };
const initialCompanyLogin = { company_name: "", password: "" };
const initialRfq = {
  company_id: "",
  title: "",
  sector: "",
  item: "",
  quantity: 10,
  budget: "",
  priority: "High",
  deadline: "",
  specifications: "",
  approval_required: true,
};
const initialQuote = { rfq_id: "", vendor_id: "", price: 50000, delivery_days: 7, warranty_months: 12, notes: "" };
const initialPo = { rfq_id: "", vendor_id: "", company_id: "", item: "", quantity: 1, approved_by: "" };
const initialInventory = { sku: "", item_name: "", quantity_on_hand: 0, reorder_level: 0, warehouse: "" };
const initialFinance = { record_type: "Invoice", reference_id: "", amount: 0, status: "Pending", notes: "" };
const initialRating = { vendor_id: "", score: 5, feedback: "" };
const initialChatMessages = [
  {
    role: "assistant",
    source: "local",
    content:
      "I’m your procurement assistant. Ask me about RFQs, vendors, purchase orders, inventory, finance, or what to do next.",
  },
];

const navItems = [
  { id: "home", label: "Home" },
  { id: "about", label: "About" },
  { id: "assistant", label: "Assistant" },
  { id: "register", label: "Register" },
  { id: "contact", label: "Contact" },
];

const defaultKpis = {
  vendors: 0,
  rfqs: 0,
  quotes: 0,
  purchase_orders: 0,
  inventory_items: 0,
  finance_records: 0,
};

function App() {
  const [page, setPage] = useState("home");
  const [authMode, setAuthMode] = useState("login");
  const [authRole, setAuthRole] = useState("company");
  const [session, setSession] = useState(loadSession());
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [dashboard, setDashboard] = useState({ kpis: {}, insights: [] });
  const [rfqs, setRfqs] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [financeRecords, setFinanceRecords] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [vendorRegister, setVendorRegister] = useState(initialVendorRegister);
  const [companyRegister, setCompanyRegister] = useState(initialCompanyRegister);
  const [vendorLogin, setVendorLogin] = useState(initialVendorLogin);
  const [companyLogin, setCompanyLogin] = useState(initialCompanyLogin);
  const [rfqForm, setRfqForm] = useState(initialRfq);
  const [quoteForm, setQuoteForm] = useState(initialQuote);
  const [poForm, setPoForm] = useState(initialPo);
  const [inventoryForm, setInventoryForm] = useState(initialInventory);
  const [financeForm, setFinanceForm] = useState(initialFinance);
  const [ratingForm, setRatingForm] = useState(initialRating);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState(initialChatMessages);
  const [apiStatus, setApiStatus] = useState({ state: "checking", message: "Checking backend connection..." });

  useEffect(() => {
    localStorage.setItem("procurement_platform_session_v2", JSON.stringify(session));
  }, [session]);

  useEffect(() => {
    checkApiHealth();
  }, []);

  useEffect(() => {
    if (session.loggedIn) {
      loadCommandCenter();
    }
  }, [session.loggedIn]);

  async function checkApiHealth() {
    try {
      const data = await api("/health");
      setApiStatus({ state: "online", message: data.message || "Backend connected" });
    } catch (error) {
      setApiStatus({ state: "offline", message: error.message });
    }
  }

  async function loadCommandCenter() {
    try {
      setApiStatus({ state: "checking", message: "Loading live workspace data..." });
      const [summary, rfqData, vendorData, inventoryData, financeData, poData] = await Promise.all([
        api("/dashboard/summary"),
        api("/rfqs"),
        api("/vendors"),
        api("/inventory"),
        api("/finance-records"),
        api("/purchase-orders"),
      ]);
      setDashboard(summary);
      setRfqs(rfqData.rfqs || []);
      setVendors(vendorData.vendors || []);
      setInventory(inventoryData.inventory || []);
      setFinanceRecords(financeData.records || []);
      setPurchaseOrders(poData.purchase_orders || []);
      setApiStatus({ state: "online", message: "Live backend connected" });
    } catch (error) {
      setNotice(error.message);
      setApiStatus({ state: "offline", message: error.message });
    }
  }

  async function loadQuotes(rfqId) {
    if (!rfqId) return;
    try {
      const data = await api(`/quotes/rfq/${rfqId}`);
      setQuotes(data.quotes || []);
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    try {
      setBusy("auth");
      if (authMode === "register" && authRole === "vendor") {
        const data = await api("/auth/vendor/register", { method: "POST", body: JSON.stringify(vendorRegister) });
        setSession({ loggedIn: true, role: "vendor", account: data.vendor });
        setQuoteForm((current) => ({ ...current, vendor_id: data.vendor.id }));
        setNotice(`Vendor created. Your vendor ID is ${data.vendor.id}`);
        setVendorRegister(initialVendorRegister);
      } else if (authMode === "register" && authRole === "company") {
        const data = await api("/auth/company/register", { method: "POST", body: JSON.stringify(companyRegister) });
        setSession({ loggedIn: true, role: "company", account: data.company });
        setRfqForm((current) => ({ ...current, company_id: data.company.id }));
        setPoForm((current) => ({ ...current, company_id: data.company.id }));
        setNotice(`Company account created for ${data.company.company_name}`);
        setCompanyRegister(initialCompanyRegister);
      } else if (authMode === "login" && authRole === "vendor") {
        const data = await api("/auth/vendor/login", { method: "POST", body: JSON.stringify(vendorLogin) });
        setSession({ loggedIn: true, role: "vendor", account: data.vendor });
        setQuoteForm((current) => ({ ...current, vendor_id: data.vendor.id }));
        setNotice(`Welcome back, ${data.vendor.name}`);
      } else {
        const data = await api("/auth/company/login", { method: "POST", body: JSON.stringify(companyLogin) });
        setSession({ loggedIn: true, role: "company", account: data.company });
        setRfqForm((current) => ({ ...current, company_id: data.company.id }));
        setPoForm((current) => ({ ...current, company_id: data.company.id }));
        setNotice(`Welcome back, ${data.company.company_name}`);
      }
      setPage("workspace");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function handleCreateRfq(event) {
    event.preventDefault();
    try {
      setBusy("rfq");
      const payload = {
        ...rfqForm,
        company_id: session.account?.id || rfqForm.company_id,
        budget: rfqForm.budget ? Number(rfqForm.budget) : null,
        quantity: Number(rfqForm.quantity),
      };
      const data = await api("/rfqs", { method: "POST", body: JSON.stringify(payload) });
      setNotice(`RFQ created. ID: ${data.rfq_id}`);
      setQuoteForm((current) => ({ ...current, rfq_id: data.rfq_id }));
      setPoForm((current) => ({
        ...current,
        rfq_id: data.rfq_id,
        vendor_id: data.recommended_vendor?.vendor_id || "",
        item: payload.item,
        quantity: payload.quantity,
        company_id: payload.company_id,
      }));
      setAnalysis({
        rfq: { ...payload, id: data.rfq_id },
        best_vendor: data.recommended_vendor,
        comparison: data.recommended_vendors || [],
      });
      setRatingForm((current) => ({ ...current, vendor_id: data.recommended_vendor?.vendor_id || current.vendor_id }));
      setRfqForm((current) => ({ ...initialRfq, company_id: current.company_id }));
      await loadCommandCenter();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function handleSubmitQuote(event) {
    event.preventDefault();
    try {
      setBusy("quote");
      const payload = {
        ...quoteForm,
        vendor_id: session.role === "vendor" ? session.account.id : quoteForm.vendor_id,
        price: Number(quoteForm.price),
        delivery_days: Number(quoteForm.delivery_days),
        warranty_months: Number(quoteForm.warranty_months),
      };
      const data = await api("/quotes", { method: "POST", body: JSON.stringify(payload) });
      setNotice(`Quote submitted. Quote ID: ${data.quote_id}`);
      setPoForm((current) => ({ ...current, vendor_id: payload.vendor_id, rfq_id: payload.rfq_id }));
      setRatingForm((current) => ({ ...current, vendor_id: payload.vendor_id }));
      await loadQuotes(payload.rfq_id);
      await loadCommandCenter();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function handleAnalyzeRfq() {
    if (!quoteForm.rfq_id) {
      setNotice("Enter or select an RFQ ID first.");
      return;
    }
    try {
      setBusy("analysis");
      const data = await api(`/analysis/rfq/${quoteForm.rfq_id}`);
      setAnalysis(data);
      setPoForm((current) => ({
        ...current,
        rfq_id: data.rfq.id,
        vendor_id: data.best_vendor.vendor_id,
        item: data.rfq.item,
        quantity: data.rfq.quantity,
        company_id: data.rfq.company_id || session.account?.id || "",
      }));
      setRatingForm((current) => ({ ...current, vendor_id: data.best_vendor.vendor_id }));
      await loadQuotes(quoteForm.rfq_id);
      setNotice("AI vendor recommendation completed successfully.");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function handleCreatePo(event) {
    event.preventDefault();
    try {
      setBusy("po");
      const payload = { ...poForm, quantity: Number(poForm.quantity) };
      const data = await api("/purchase-orders", { method: "POST", body: JSON.stringify(payload) });
      setNotice(`Purchase order generated. ID: ${data.purchase_order_id}`);
      setFinanceForm((current) => ({ ...current, reference_id: data.purchase_order_id }));
      await loadCommandCenter();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function handleCreateInventory(event) {
    event.preventDefault();
    try {
      setBusy("inventory");
      const payload = {
        ...inventoryForm,
        quantity_on_hand: Number(inventoryForm.quantity_on_hand),
        reorder_level: Number(inventoryForm.reorder_level),
      };
      await api("/inventory", { method: "POST", body: JSON.stringify(payload) });
      setNotice("Inventory item added.");
      setInventoryForm(initialInventory);
      await loadCommandCenter();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function handleCreateFinanceRecord(event) {
    event.preventDefault();
    try {
      setBusy("finance");
      const payload = { ...financeForm, amount: Number(financeForm.amount) };
      await api("/finance-records", { method: "POST", body: JSON.stringify(payload) });
      setNotice("Finance record created.");
      setFinanceForm(initialFinance);
      await loadCommandCenter();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function handleRateVendor(event) {
    event.preventDefault();
    try {
      setBusy("rating");
      await api(`/vendors/${ratingForm.vendor_id}/ratings`, {
        method: "POST",
        body: JSON.stringify({
          company_name: session.account?.company_name || "",
          score: Number(ratingForm.score),
          feedback: ratingForm.feedback,
        }),
      });
      setNotice("Vendor rating saved for future recommendations.");
      setRatingForm(initialRating);
      await loadCommandCenter();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function handleChatSubmit(event) {
    event.preventDefault();
    const message = chatInput.trim();
    if (!message) return;

    const nextMessages = [...chatMessages, { role: "user", content: message }];
    setChatMessages(nextMessages);
    setChatInput("");

    try {
      setBusy("chat");
      const data = await api("/chatbot", {
        method: "POST",
        body: JSON.stringify({
          message,
          history: nextMessages.slice(-8),
        }),
      });
      setChatMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.reply,
          source: data.provider === "openai" ? data.model || "openai" : "local",
        },
      ]);
    } catch (error) {
      setChatMessages((current) => [
        ...current,
        {
          role: "assistant",
          source: "local",
          content: `I hit an error while replying: ${error.message}`,
        },
      ]);
    } finally {
      setBusy("");
    }
  }

  const heroStats = useMemo(
    () => [
      { label: "Zero-touch target", value: "8 ERP modules" },
      { label: "AI engine focus", value: "RFQ to vendor selection" },
      { label: "Business fit", value: "B2B enterprises and SMEs" },
    ],
    []
  );

  const recommendedVendorOptions = (analysis?.comparison || []).map((item) => ({
    label: `${item.vendor_name} (${item.domain || "general"})`,
    value: item.vendor_id,
  }));

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="brand">
          <div className="brand-badge">PP</div>
          <div>
            <p className="eyebrow">AI Procurement ERP</p>
            <h1>Procurement Platform</h1>
          </div>
        </div>

        <nav className="nav-bar">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-button ${page === item.id ? "active" : ""}`}
              onClick={() => setPage(item.id)}
            >
              {item.label}
            </button>
          ))}
          <button
            className={`nav-button ${page === "workspace" ? "active" : ""}`}
            onClick={() => setPage("workspace")}
          >
            Workspace
          </button>
          <button
            className="nav-button soft"
            onClick={() => {
              setSession({ loggedIn: false, role: "", account: null });
              setPage("register");
              setNotice("Session cleared. Please log in again.");
            }}
          >
            {session.loggedIn ? "Log Out" : "Login"}
          </button>
        </nav>
      </header>

      {notice ? <div className="notice-banner">{notice}</div> : null}

      {page === "home" ? (
        <section className="hero-layout">
          <article className="hero-panel">
            <p className="eyebrow">Reduce Manual Work</p>
            <h2>Complete AI system for the full procurement lifecycle.</h2>
            <p className="lead">
              Vendor management, RFQs, quote analysis, vendor selection, approvals,
              purchase orders, inventory, finance, and executive analytics all
              connected in one intelligent B2B platform.
            </p>
            <div className="hero-actions">
              <button className="primary-button" onClick={() => setPage("register")}>
                Launch Secure Access
              </button>
              <button className="secondary-button" onClick={() => setPage("assistant")}>
                Open AI Assistant
              </button>
              <button className="secondary-button" onClick={() => setPage("workspace")}>
                Explore ERP Workspace
              </button>
            </div>
          </article>

          <article className="hero-card-grid">
            {heroStats.map((item) => (
              <div key={item.label} className="spotlight-card">
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
            <div className={`spotlight-card status-card ${apiStatus.state}`}>
              <span>Backend status</span>
              <strong>{apiStatus.state === "online" ? "Connected" : apiStatus.state === "checking" ? "Checking" : "Needs attention"}</strong>
              <p>{apiStatus.message}</p>
            </div>
          </article>
        </section>
      ) : null}

      {page === "about" ? (
        <section className="feature-section">
          <SectionHeading
            eyebrow="Why It Stands Out"
            title="Built as an intelligent procurement operating system"
            text="This MVP goes beyond forms and records. It adds workflow intelligence, structured approvals, post-order learning, and downstream ERP continuity."
          />
          <div className="feature-grid">
            {[
              "Role-based portals for companies and vendors",
              "Centralized RFQ lifecycle with approval hooks",
              "AI-assisted quote comparison and vendor recommendation",
              "Purchase order generation from selected vendors",
              "Inventory and finance modules as connected downstream systems",
              "Post-order vendor ratings to improve future selections",
              "Dashboard KPIs and strategic insights for leadership",
              "Expandable foundation for document AI and OCR ingestion",
            ].map((feature) => (
              <article key={feature} className="module-card">
                <h3>{feature}</h3>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {page === "assistant" ? (
        <section className="assistant-page">
          <SectionHeading
            eyebrow="Open Assistant"
            title="AI procurement copilot built into the website"
            text="Use the assistant to understand workflow steps, summarize live records, and guide vendor selection, purchase orders, inventory, and finance actions."
          />
          <div className="assistant-layout">
            <article className="module-card">
              <h3>What the assistant can help with</h3>
              <ul className="insight-list">
                <li>Summarize dashboard activity and recent RFQs</li>
                <li>Explain vendor comparison and quote analysis</li>
                <li>Guide the full RFQ to PO workflow</li>
                <li>Review inventory, finance, and vendor rating status</li>
              </ul>
              <div className={`assistant-status ${apiStatus.state}`}>
                <strong>{apiStatus.state === "online" ? "Assistant ready" : "Assistant limited"}</strong>
                <p>{apiStatus.message}</p>
              </div>
            </article>
            <AssistantPanel
              busy={busy === "chat"}
              chatMessages={chatMessages}
              chatInput={chatInput}
              setChatInput={setChatInput}
              handleChatSubmit={handleChatSubmit}
            />
          </div>
        </section>
      ) : null}

      {page === "register" ? (
        <section className="auth-shell">
          <SectionHeading
            eyebrow="Secure Access"
            title="Persistent accounts for vendors and companies"
            text="Choose role-specific registration or login. Existing accounts reopen the same stored Firestore data."
          />
          <div className="auth-controls">
            <div className="pill-toggle">
              <button className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")}>Login</button>
              <button className={authMode === "register" ? "active" : ""} onClick={() => setAuthMode("register")}>Register</button>
            </div>
            <div className="pill-toggle">
              <button className={authRole === "company" ? "active" : ""} onClick={() => setAuthRole("company")}>Company</button>
              <button className={authRole === "vendor" ? "active" : ""} onClick={() => setAuthRole("vendor")}>Vendor</button>
            </div>
          </div>

          <form className="auth-card" onSubmit={handleAuthSubmit}>
            {authMode === "register" && authRole === "company" ? (
              <>
                <Input label="Company Name" value={companyRegister.company_name} onChange={(value) => setCompanyRegister({ ...companyRegister, company_name: value })} />
                <Input label="Company Email" value={companyRegister.email} onChange={(value) => setCompanyRegister({ ...companyRegister, email: value })} />
                <Input label="Industry" value={companyRegister.industry} onChange={(value) => setCompanyRegister({ ...companyRegister, industry: value })} />
                <Input type="password" label="Password" value={companyRegister.password} onChange={(value) => setCompanyRegister({ ...companyRegister, password: value })} />
              </>
            ) : null}

            {authMode === "register" && authRole === "vendor" ? (
              <>
                <Input label="Vendor Name" value={vendorRegister.name} onChange={(value) => setVendorRegister({ ...vendorRegister, name: value })} />
                <Input label="Selling Domain" value={vendorRegister.domain} onChange={(value) => setVendorRegister({ ...vendorRegister, domain: value })} />
                <Input label="Products / Keywords" value={vendorRegister.catalog_keywords} onChange={(value) => setVendorRegister({ ...vendorRegister, catalog_keywords: value })} />
                <Input label="Business Email" value={vendorRegister.company_email} onChange={(value) => setVendorRegister({ ...vendorRegister, company_email: value })} />
                <Input label="Location" value={vendorRegister.location} onChange={(value) => setVendorRegister({ ...vendorRegister, location: value })} />
                <Input type="password" label="Password" value={vendorRegister.password} onChange={(value) => setVendorRegister({ ...vendorRegister, password: value })} />
                <p className="helper-copy">Vendor ID is generated automatically after registration.</p>
              </>
            ) : null}

            {authMode === "login" && authRole === "company" ? (
              <>
                <Input label="Company Name" value={companyLogin.company_name} onChange={(value) => setCompanyLogin({ ...companyLogin, company_name: value })} />
                <Input type="password" label="Password" value={companyLogin.password} onChange={(value) => setCompanyLogin({ ...companyLogin, password: value })} />
              </>
            ) : null}

            {authMode === "login" && authRole === "vendor" ? (
              <>
                <Input label="Vendor ID" value={vendorLogin.vendor_id} onChange={(value) => setVendorLogin({ ...vendorLogin, vendor_id: value })} />
                <Input type="password" label="Password" value={vendorLogin.password} onChange={(value) => setVendorLogin({ ...vendorLogin, password: value })} />
              </>
            ) : null}

            <button className="primary-button full" disabled={busy === "auth"}>
              {busy === "auth" ? "Processing..." : authMode === "login" ? "Continue to Workspace" : "Create Account"}
            </button>
          </form>
        </section>
      ) : null}

      {page === "contact" ? (
        <section className="contact-layout">
          <SectionHeading
            eyebrow="Contact"
            title="Support, partnerships, and product feedback"
            text="Use Procurement Platform as the control layer for procurement modernization programs across manufacturing, retail, logistics, and enterprise supply chains."
          />
          <div className="contact-grid">
            <article className="module-card">
              <h3>Support Mail</h3>
              <p>support@procurementplatform.ai</p>
            </article>
            <article className="module-card">
              <h3>Recommended Action</h3>
              <p>Develop the MVP on RFQ to quote analysis to vendor selection, then expand into a full ERP ecosystem.</p>
            </article>
            <article className="module-card">
              <h3>Lead Source</h3>
              <p>Web Platform</p>
            </article>
            <article className="module-card">
              <h3>Business Category</h3>
              <p>B2B for enterprises and SMEs</p>
            </article>
          </div>
        </section>
      ) : null}

      {page === "workspace" ? (
        <section className="workspace-shell">
          <SectionHeading
            eyebrow="ERP Workspace"
            title={session.loggedIn ? `Welcome, ${session.role === "company" ? session.account.company_name : session.account.name}` : "Strategic procurement command center"}
            text="Every major module is available here, with role-sensitive actions and AI-assisted decision support."
          />

          {!session.loggedIn ? (
            <article className="module-card wide workspace-guest">
              <h3>Login to unlock full ERP actions</h3>
              <p>
                The website is ready, but account-based actions like creating RFQs, saving quotes,
                generating purchase orders, and rating vendors need a company or vendor login.
              </p>
              <div className="hero-actions">
                <button className="primary-button" onClick={() => setPage("register")}>Login or Register</button>
                <button className="secondary-button" onClick={() => setPage("assistant")}>Ask the Assistant</button>
              </div>
            </article>
          ) : null}

          <div className="kpi-grid">
            {Object.entries(Object.keys(dashboard.kpis || {}).length ? dashboard.kpis : defaultKpis).map(([key, value]) => (
              <article key={key} className="kpi-card">
                <span>{formatLabel(key)}</span>
                <strong>{value}</strong>
              </article>
            ))}
          </div>

          <div className="workspace-grid">
            <article className="module-card wide">
              <h3>Executive Insight Board</h3>
              <ul className="insight-list">
                {(dashboard.insights || []).map((insight) => (
                  <li key={insight}>{insight}</li>
                ))}
              </ul>
            </article>

            {session.role === "company" ? (
              <>
                <FormCard title="1. RFQ Management" subtitle="Create new requests for quotation with procurement context." onSubmit={handleCreateRfq} busy={busy === "rfq"} busyLabel="Creating RFQ..." submitLabel="Create RFQ">
                  <Input label="Title" value={rfqForm.title} onChange={(value) => setRfqForm({ ...rfqForm, title: value })} />
                  <Input label="Item" value={rfqForm.item} onChange={(value) => setRfqForm({ ...rfqForm, item: value })} />
                  <Input label="Sector" value={rfqForm.sector} onChange={(value) => setRfqForm({ ...rfqForm, sector: value })} />
                  <div className="split-grid">
                    <Input type="number" label="Quantity" value={rfqForm.quantity} onChange={(value) => setRfqForm({ ...rfqForm, quantity: value })} />
                    <Input type="number" label="Budget" value={rfqForm.budget} onChange={(value) => setRfqForm({ ...rfqForm, budget: value })} />
                  </div>
                  <div className="split-grid">
                    <Input label="Priority" value={rfqForm.priority} onChange={(value) => setRfqForm({ ...rfqForm, priority: value })} />
                    <Input label="Deadline" value={rfqForm.deadline} onChange={(value) => setRfqForm({ ...rfqForm, deadline: value })} />
                  </div>
                  <TextArea label="Specifications" value={rfqForm.specifications} onChange={(value) => setRfqForm({ ...rfqForm, specifications: value })} />
                </FormCard>

                <FormCard
                  title="2. AI Vendor Recommendation"
                  subtitle="Use the RFQ to auto-filter suppliers and surface the best-fit vendor list."
                  onSubmit={(event) => {
                    event.preventDefault();
                    handleAnalyzeRfq();
                  }}
                  busy={busy === "analysis"}
                  busyLabel="Analyzing vendors..."
                  submitLabel="Refresh Vendor Recommendations"
                >
                  <Input label="RFQ ID" value={quoteForm.rfq_id} onChange={(value) => setQuoteForm({ ...quoteForm, rfq_id: value })} />
                  <p className="helper-copy">Companies no longer need to enter vendor IDs manually. The AI matches vendors using the RFQ item, sector, specifications, and vendor performance history.</p>
                </FormCard>

                <article className="module-card wide">
                  <div className="module-header">
                    <div>
                      <h3>3. AI Vendor Comparison</h3>
                      <p>Review the shortlisted vendors and the current recommendation for this RFQ.</p>
                    </div>
                    <button className="primary-button fit" onClick={handleAnalyzeRfq} disabled={busy === "analysis"}>
                      {busy === "analysis" ? "Analyzing..." : "Run AI Analysis"}
                    </button>
                  </div>
                  <div className="comparison-grid">
                    <DataTable title="Submitted Quotes" columns={["Vendor", "Price", "Delivery", "Warranty"]} rows={quotes.map((quote) => [quote.vendor_name || quote.vendor_id, quote.price, `${quote.delivery_days} days`, `${quote.warranty_months} months`])} />
                    <DataTable title="Recommended Vendors" columns={["Vendor", "Match", "Rating", "Reason"]} rows={(analysis?.comparison || []).map((item) => [item.vendor_name, item.match_score?.toFixed(3) || "-", item.rating, item.reason])} />
                  </div>
                  {analysis ? <div className="analysis-highlight"><h4>Recommended Vendor</h4><p>{analysis.best_vendor.vendor_name || analysis.best_vendor.vendor_id}</p><span>AI score: {(analysis.best_vendor.score ?? analysis.best_vendor.match_score ?? 0).toFixed(4)}</span></div> : null}
                </article>

                <FormCard title="4. Purchase Order Generation" subtitle="Convert selected vendor outcomes into an issued purchase order." onSubmit={handleCreatePo} busy={busy === "po"} busyLabel="Generating PO..." submitLabel="Generate Purchase Order">
                  <Input label="RFQ ID" value={poForm.rfq_id} onChange={(value) => setPoForm({ ...poForm, rfq_id: value })} />
                  <Select
                    label="Recommended Vendor"
                    value={poForm.vendor_id}
                    onChange={(value) => setPoForm({ ...poForm, vendor_id: value })}
                    options={recommendedVendorOptions}
                    placeholder="Select a recommended vendor"
                  />
                  <Input label="Item" value={poForm.item} onChange={(value) => setPoForm({ ...poForm, item: value })} />
                  <div className="split-grid">
                    <Input type="number" label="Quantity" value={poForm.quantity} onChange={(value) => setPoForm({ ...poForm, quantity: value })} />
                    <Input label="Approved By" value={poForm.approved_by} onChange={(value) => setPoForm({ ...poForm, approved_by: value })} />
                  </div>
                </FormCard>

                <FormCard title="5. Inventory Management" subtitle="Track incoming goods and warehouse readiness." onSubmit={handleCreateInventory} busy={busy === "inventory"} busyLabel="Saving inventory..." submitLabel="Add Inventory Item">
                  <Input label="SKU" value={inventoryForm.sku} onChange={(value) => setInventoryForm({ ...inventoryForm, sku: value })} />
                  <Input label="Item Name" value={inventoryForm.item_name} onChange={(value) => setInventoryForm({ ...inventoryForm, item_name: value })} />
                  <div className="split-grid">
                    <Input type="number" label="Quantity On Hand" value={inventoryForm.quantity_on_hand} onChange={(value) => setInventoryForm({ ...inventoryForm, quantity_on_hand: value })} />
                    <Input type="number" label="Reorder Level" value={inventoryForm.reorder_level} onChange={(value) => setInventoryForm({ ...inventoryForm, reorder_level: value })} />
                  </div>
                  <Input label="Warehouse" value={inventoryForm.warehouse} onChange={(value) => setInventoryForm({ ...inventoryForm, warehouse: value })} />
                </FormCard>

                <FormCard title="6. Finance Integration" subtitle="Create linked finance records for invoices, accruals, and payment readiness." onSubmit={handleCreateFinanceRecord} busy={busy === "finance"} busyLabel="Saving finance..." submitLabel="Create Finance Record">
                  <Input label="Record Type" value={financeForm.record_type} onChange={(value) => setFinanceForm({ ...financeForm, record_type: value })} />
                  <Input label="Reference ID" value={financeForm.reference_id} onChange={(value) => setFinanceForm({ ...financeForm, reference_id: value })} />
                  <div className="split-grid">
                    <Input type="number" label="Amount" value={financeForm.amount} onChange={(value) => setFinanceForm({ ...financeForm, amount: value })} />
                    <Input label="Status" value={financeForm.status} onChange={(value) => setFinanceForm({ ...financeForm, status: value })} />
                  </div>
                  <TextArea label="Finance Notes" value={financeForm.notes} onChange={(value) => setFinanceForm({ ...financeForm, notes: value })} />
                </FormCard>

                <FormCard title="7. Post-Order Vendor Rating" subtitle="Let companies rate vendors after order receipt so the AI keeps learning." onSubmit={handleRateVendor} busy={busy === "rating"} busyLabel="Saving rating..." submitLabel="Rate Vendor">
                  <Input label="Vendor ID" value={ratingForm.vendor_id} onChange={(value) => setRatingForm({ ...ratingForm, vendor_id: value })} />
                  <Input type="number" label="Rating Out Of 5" value={ratingForm.score} onChange={(value) => setRatingForm({ ...ratingForm, score: value })} />
                  <TextArea label="Feedback" value={ratingForm.feedback} onChange={(value) => setRatingForm({ ...ratingForm, feedback: value })} />
                </FormCard>
              </>
            ) : null}

            {session.role === "vendor" ? (
              <>
                <article className="module-card">
                  <h3>Vendor Profile</h3>
                  <p><strong>Vendor ID:</strong> {session.account?.id}</p>
                  <p><strong>Vendor Name:</strong> {session.account?.name}</p>
                  <p><strong>Domain:</strong> {session.account?.domain}</p>
                  <p><strong>Current Rating:</strong> {session.account?.rating ?? 0}</p>
                </article>

                <FormCard title="Vendor Quote Desk" subtitle="See only the essentials needed to respond to RFQs." onSubmit={handleSubmitQuote} busy={busy === "quote"} busyLabel="Submitting quote..." submitLabel="Submit Quote">
                  <Input label="RFQ ID" value={quoteForm.rfq_id} onChange={(value) => setQuoteForm({ ...quoteForm, rfq_id: value })} />
                  <Input label="Vendor ID" value={quoteForm.vendor_id} onChange={(value) => setQuoteForm({ ...quoteForm, vendor_id: value })} />
                  <div className="split-grid">
                    <Input type="number" label="Price" value={quoteForm.price} onChange={(value) => setQuoteForm({ ...quoteForm, price: value })} />
                    <Input type="number" label="Delivery Days" value={quoteForm.delivery_days} onChange={(value) => setQuoteForm({ ...quoteForm, delivery_days: value })} />
                  </div>
                  <Input type="number" label="Warranty Months" value={quoteForm.warranty_months} onChange={(value) => setQuoteForm({ ...quoteForm, warranty_months: value })} />
                  <TextArea label="Notes" value={quoteForm.notes} onChange={(value) => setQuoteForm({ ...quoteForm, notes: value })} />
                </FormCard>
              </>
            ) : null}

            <article className="module-card wide">
              <h3>ERP Snapshot Tables</h3>
              <div className="snapshot-grid">
                <DataTable title="RFQs" columns={["Title", "Sector", "Status"]} rows={rfqs.map((rfq) => [rfq.title, rfq.sector, rfq.status])} />
                <DataTable title="Vendors" columns={["Name", "Domain", "Rating"]} rows={vendors.map((vendor) => [vendor.name, vendor.domain, vendor.rating ?? 0])} />
                <DataTable title="Purchase Orders" columns={["RFQ", "Vendor", "Status"]} rows={purchaseOrders.map((po) => [po.rfq_id, po.vendor_id, po.status])} />
                <DataTable title="Inventory" columns={["SKU", "Item", "Stock"]} rows={inventory.map((item) => [item.sku, item.item_name, item.quantity_on_hand])} />
                <DataTable title="Finance" columns={["Type", "Reference", "Status"]} rows={financeRecords.map((record) => [record.record_type, record.reference_id, record.status])} />
              </div>
            </article>

            <AssistantPanel
              wide
              busy={busy === "chat"}
              chatMessages={chatMessages}
              chatInput={chatInput}
              setChatInput={setChatInput}
              handleChatSubmit={handleChatSubmit}
            />
          </div>
        </section>
      ) : null}

      <div className={`chatbot-shell ${chatOpen ? "open" : ""}`}>
        <button className="chatbot-toggle" onClick={() => setChatOpen((current) => !current)}>
          {chatOpen ? "Close Assistant" : "Open Assistant"}
        </button>

        {chatOpen ? (
          <AssistantPanel
            compact
            busy={busy === "chat"}
            chatMessages={chatMessages}
            chatInput={chatInput}
            setChatInput={setChatInput}
            handleChatSubmit={handleChatSubmit}
          />
        ) : null}
      </div>
    </div>
  );
}

function SectionHeading({ eyebrow, title, text }) {
  return (
    <div className="section-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

function Input({ label, value, onChange, type = "text" }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function TextArea({ label, value, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea rows="4" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Select({ label, value, onChange, options, placeholder }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FormCard({ title, subtitle, children, onSubmit, busy, busyLabel, submitLabel }) {
  return (
    <form className="module-card" onSubmit={onSubmit}>
      <div className="module-header">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
      </div>
      <div className="form-stack">{children}</div>
      <button className="primary-button full" type="submit" disabled={busy}>
        {busy ? busyLabel : submitLabel}
      </button>
    </form>
  );
}

function AssistantPanel({
  busy,
  chatMessages,
  chatInput,
  setChatInput,
  handleChatSubmit,
  compact = false,
  wide = false,
}) {
  return (
    <section className={`chatbot-panel embedded ${compact ? "compact" : ""} ${wide ? "wide" : ""}`}>
      <div className="chatbot-header">
        <div>
          <p className="eyebrow">Procurement Copilot</p>
          <h3>Chat Assistant</h3>
        </div>
      </div>

      <div className="chatbot-messages">
        {chatMessages.map((message, index) => (
          <article key={`${message.role}-${index}`} className={`chat-bubble ${message.role}`}>
            <span>
              {message.role === "assistant"
                ? `Assistant${message.source ? ` - ${message.source}` : ""}`
                : "You"}
            </span>
            <p>{message.content}</p>
          </article>
        ))}
      </div>

      <form className="chatbot-form" onSubmit={handleChatSubmit}>
        <textarea
          rows="3"
          placeholder="Ask about RFQs, vendors, finance, or the next workflow step..."
          value={chatInput}
          onChange={(event) => setChatInput(event.target.value)}
        />
        <button className="primary-button full" type="submit" disabled={busy}>
          {busy ? "Thinking..." : "Send Message"}
        </button>
      </form>
    </section>
  );
}

function DataTable({ title, columns, rows }) {
  return (
    <div className="table-card">
      <h4>{title}</h4>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((row, index) => (
                <tr key={`${title}-${index}`}>
                  {row.map((cell, cellIndex) => <td key={`${title}-${index}-${cellIndex}`}>{cell}</td>)}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length}>No data yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function loadSession() {
  try {
    const raw = localStorage.getItem("procurement_platform_session_v2");
    return raw ? JSON.parse(raw) : { loggedIn: false, role: "", account: null };
  } catch {
    return { loggedIn: false, role: "", account: null };
  }
}

function formatLabel(value) {
  return value.replaceAll("_", " ");
}

export default App;
