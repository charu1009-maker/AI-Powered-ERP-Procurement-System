import os
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from ai_engine import recommend_vendors_for_rfq, select_best_vendor
from firebase_config import db

try:
    from openai import OpenAI
except ImportError:  # pragma: no cover - optional until dependency is installed
    OpenAI = None


def utc_now() -> str:
    return datetime.now(UTC).isoformat()


def serialize_document(doc) -> dict[str, Any]:
    return {"id": doc.id, **doc.to_dict()}


def find_one(collection: str, field: str, value: Any):
    docs = db.collection(collection).where(field, "==", value).limit(1).stream()
    return next(docs, None)


def require_document(collection: str, document_id: str):
    doc = db.collection(collection).document(document_id).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail=f"{collection[:-1].capitalize()} not found")
    return doc


class VendorRegistration(BaseModel):
    name: str
    password: str
    domain: str
    company_email: str | None = ""
    location: str | None = ""
    catalog_keywords: str | None = ""
    defect_rate: float = 0
    delay_rate: float = 0


class VendorLogin(BaseModel):
    vendor_id: str
    password: str


class CompanyRegistration(BaseModel):
    company_name: str
    email: str | None = ""
    password: str
    industry: str | None = ""


class CompanyLogin(BaseModel):
    company_name: str
    password: str


class RFQPayload(BaseModel):
    company_id: str | None = ""
    title: str
    sector: str
    item: str
    quantity: int = Field(gt=0)
    budget: float | None = None
    priority: str = "Medium"
    deadline: str | None = ""
    specifications: str | None = ""
    approval_required: bool = True


class QuotePayload(BaseModel):
    rfq_id: str
    vendor_id: str
    price: float = Field(gt=0)
    delivery_days: int = Field(gt=0)
    warranty_months: int = 0
    notes: str | None = ""


class ApprovalAction(BaseModel):
    approver_name: str
    status: str
    comments: str | None = ""


class PurchaseOrderPayload(BaseModel):
    rfq_id: str
    vendor_id: str
    company_id: str | None = ""
    item: str
    quantity: int = Field(gt=0)
    approved_by: str


class InventoryPayload(BaseModel):
    sku: str
    item_name: str
    quantity_on_hand: int = 0
    reorder_level: int = 0
    warehouse: str | None = ""


class FinanceRecordPayload(BaseModel):
    record_type: str
    reference_id: str
    amount: float
    status: str = "Pending"
    notes: str | None = ""


class VendorRatingPayload(BaseModel):
    company_name: str
    score: float = Field(ge=1, le=5)
    feedback: str | None = ""


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = []


app = FastAPI(title="Procurement Platform API")

BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / "frontend" / "dist"
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-5.4-mini")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if DIST_DIR.exists():
    app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")


@app.get("/api/health")
def health():
    return {"message": "Backend running", "timestamp": utc_now()}


@app.post("/api/auth/vendor/register")
def register_vendor(payload: VendorRegistration):
    vendor_data = {
        "name": payload.name.strip(),
        "password": payload.password.strip(),
        "domain": payload.domain.strip(),
        "sector": payload.domain.strip(),
        "company_email": payload.company_email.strip(),
        "location": payload.location.strip(),
        "catalog_keywords": payload.catalog_keywords.strip(),
        "rating": 0,
        "rating_count": 0,
        "ratings_total": 0,
        "defect_rate": payload.defect_rate,
        "delay_rate": payload.delay_rate,
        "created_at": utc_now(),
    }
    _, vendor_ref = db.collection("vendors").add(vendor_data)
    vendor_ref.update({"vendor_id": vendor_ref.id})
    return {
        "message": "Vendor registered",
        "vendor": serialize_document(vendor_ref.get()),
    }


@app.post("/api/auth/vendor/login")
def login_vendor(payload: VendorLogin):
    vendor_doc = require_document("vendors", payload.vendor_id.strip())
    vendor = vendor_doc.to_dict()
    if vendor.get("password") != payload.password.strip():
        raise HTTPException(status_code=401, detail="Invalid vendor credentials")
    return {"message": "Vendor login successful", "vendor": serialize_document(vendor_doc)}


@app.post("/api/auth/company/register")
def register_company(payload: CompanyRegistration):
    company_name = payload.company_name.strip()
    if find_one("companies", "company_name", company_name):
        raise HTTPException(status_code=409, detail="Company already registered")

    company_data = {
        "company_name": company_name,
        "email": payload.email.strip(),
        "password": payload.password.strip(),
        "industry": payload.industry.strip(),
        "created_at": utc_now(),
    }
    _, company_ref = db.collection("companies").add(company_data)
    company_ref.update({"company_id": company_ref.id})
    return {
        "message": "Company registered",
        "company": serialize_document(company_ref.get()),
    }


@app.post("/api/auth/company/login")
def login_company(payload: CompanyLogin):
    company_doc = find_one("companies", "company_name", payload.company_name.strip())
    if not company_doc:
        raise HTTPException(status_code=401, detail="Invalid company credentials")
    company = company_doc.to_dict()
    if company.get("password") != payload.password.strip():
        raise HTTPException(status_code=401, detail="Invalid company credentials")
    return {"message": "Company login successful", "company": serialize_document(company_doc)}


@app.get("/api/vendors")
def list_vendors():
    docs = db.collection("vendors").stream()
    return {"vendors": [serialize_document(doc) for doc in docs]}


@app.get("/api/vendors/{vendor_id}")
def get_vendor(vendor_id: str):
    vendor_doc = require_document("vendors", vendor_id)
    return {"vendor": serialize_document(vendor_doc)}


@app.get("/api/vendors/sector/{sector}")
def get_vendors_by_sector(sector: str):
    docs = db.collection("vendors").where("sector", "==", sector).stream()
    return {"vendors": [serialize_document(doc) for doc in docs]}


@app.post("/api/vendors/{vendor_id}/ratings")
def rate_vendor(vendor_id: str, payload: VendorRatingPayload):
    vendor_ref = db.collection("vendors").document(vendor_id)
    vendor_doc = vendor_ref.get()
    vendor = vendor_doc.to_dict()
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")

    rating_count = int(vendor.get("rating_count", 0)) + 1
    ratings_total = float(vendor.get("ratings_total", 0)) + payload.score
    average_rating = ratings_total / rating_count

    vendor_ref.update(
        {
            "rating_count": rating_count,
            "ratings_total": ratings_total,
            "rating": average_rating,
        }
    )
    db.collection("vendor_ratings").add(
        {
            "vendor_id": vendor_id,
            "company_name": payload.company_name.strip(),
            "score": payload.score,
            "feedback": payload.feedback.strip(),
            "created_at": utc_now(),
        }
    )
    return {
        "message": "Vendor rated successfully",
        "vendor_id": vendor_id,
        "rating": average_rating,
        "rating_count": rating_count,
    }


@app.post("/api/rfqs")
def create_rfq(payload: RFQPayload):
    rfq_data = payload.model_dump()
    rfq_data["status"] = "Pending Approval" if payload.approval_required else "Open"
    rfq_data["created_at"] = utc_now()

    vendor_docs = db.collection("vendors").stream()
    vendors = {doc.id: doc.to_dict() for doc in vendor_docs}
    recommendations = recommend_vendors_for_rfq(vendors, rfq_data)
    rfq_data["recommended_vendors"] = recommendations
    rfq_data["recommended_vendor_id"] = recommendations[0]["vendor_id"] if recommendations else ""

    _, rfq_ref = db.collection("rfqs").add(rfq_data)

    approval = None
    if payload.approval_required:
        approval = {
            "rfq_id": rfq_ref.id,
            "status": "Pending",
            "approver_name": "",
            "comments": "",
            "created_at": utc_now(),
        }
        _, approval_ref = db.collection("approvals").add(approval)
        approval["id"] = approval_ref.id

    return {
        "message": "RFQ created",
        "rfq_id": rfq_ref.id,
        "approval": approval,
        "recommended_vendors": recommendations,
        "recommended_vendor": recommendations[0] if recommendations else None,
    }


@app.get("/api/rfqs")
def list_rfqs():
    docs = db.collection("rfqs").stream()
    return {"rfqs": [serialize_document(doc) for doc in docs]}


@app.post("/api/quotes")
def submit_quote(payload: QuotePayload):
    rfq_doc = require_document("rfqs", payload.rfq_id)
    vendor_doc = require_document("vendors", payload.vendor_id)

    quote_data = payload.model_dump()
    quote_data["created_at"] = utc_now()
    quote_data["vendor_name"] = vendor_doc.to_dict().get("name", "")
    quote_data["rfq_title"] = rfq_doc.to_dict().get("title", "")
    _, quote_ref = db.collection("quotes").add(quote_data)
    return {"message": "Quote submitted", "quote_id": quote_ref.id}


@app.get("/api/quotes/rfq/{rfq_id}")
def list_quotes_for_rfq(rfq_id: str):
    docs = db.collection("quotes").where("rfq_id", "==", rfq_id).stream()
    return {"quotes": [serialize_document(doc) for doc in docs]}


@app.get("/api/analysis/rfq/{rfq_id}")
def analyze_rfq(rfq_id: str):
    rfq_doc = require_document("rfqs", rfq_id)
    rfq = rfq_doc.to_dict()
    vendor_docs = db.collection("vendors").stream()
    vendors = {doc.id: doc.to_dict() for doc in vendor_docs}
    quote_docs = db.collection("quotes").where("rfq_id", "==", rfq_id).stream()
    quotes = [doc.to_dict() for doc in quote_docs]
    recommendations = recommend_vendors_for_rfq(vendors, rfq)

    best = select_best_vendor(vendors, quotes)
    if not best and recommendations:
        best_recommendation = recommendations[0]
        best = {
            "vendor_id": best_recommendation["vendor_id"],
            "vendor_name": best_recommendation["vendor_name"],
            "score": best_recommendation["match_score"],
            "price": None,
            "delivery_days": None,
            "recommendation_basis": "vendor_match",
        }
    if not best:
        raise HTTPException(status_code=404, detail="No suitable vendors found for this RFQ")

    comparison = []
    for recommendation in recommendations:
        vendor = vendors.get(recommendation["vendor_id"], {})
        matching_quote = next((quote for quote in quotes if quote["vendor_id"] == recommendation["vendor_id"]), {})
        comparison.append(
            {
                "vendor_id": recommendation["vendor_id"],
                "vendor_name": vendor.get("name", "Unknown Vendor"),
                "price": matching_quote.get("price"),
                "delivery_days": matching_quote.get("delivery_days"),
                "warranty_months": matching_quote.get("warranty_months"),
                "rating": vendor.get("rating", 0),
                "domain": vendor.get("domain", ""),
                "match_score": recommendation["match_score"],
                "reason": recommendation["reason"],
            }
        )

    return {
        "rfq": {"id": rfq_id, **rfq},
        "best_vendor": best,
        "comparison": comparison,
        "insights": [
            "AI now shortlists vendors automatically using RFQ item, sector, specifications, and vendor catalog fit.",
            "If quotes are available, AI balances quote price and delivery with vendor quality history.",
            "Highest-rated vendors improve over time when companies submit post-order feedback.",
            "Vendors can still submit quotes, but companies no longer need to type vendor IDs during RFQ creation.",
        ],
    }


@app.post("/api/approvals/{approval_id}/action")
def action_approval(approval_id: str, payload: ApprovalAction):
    approval_ref = db.collection("approvals").document(approval_id)
    approval_doc = approval_ref.get()
    approval = approval_doc.to_dict()
    if not approval:
        raise HTTPException(status_code=404, detail="Approval request not found")

    next_status = payload.status.strip().title()
    if next_status not in {"Approved", "Rejected"}:
        raise HTTPException(status_code=400, detail="status must be Approved or Rejected")

    approval_ref.update(
        {
            "approver_name": payload.approver_name.strip(),
            "status": next_status,
            "comments": payload.comments.strip(),
            "acted_at": utc_now(),
        }
    )
    db.collection("rfqs").document(approval["rfq_id"]).update(
        {"status": "Open" if next_status == "Approved" else "Rejected"}
    )
    return {"message": f"Approval {next_status.lower()} successfully"}


@app.post("/api/purchase-orders")
def create_purchase_order(payload: PurchaseOrderPayload):
    po_data = payload.model_dump()
    po_data["status"] = "Issued"
    po_data["created_at"] = utc_now()
    _, po_ref = db.collection("purchase_orders").add(po_data)

    db.collection("inventory_movements").add(
        {
            "reference_type": "purchase_order",
            "reference_id": po_ref.id,
            "item": payload.item,
            "quantity": payload.quantity,
            "movement_type": "incoming",
            "created_at": utc_now(),
        }
    )
    db.collection("finance_records").add(
        {
            "record_type": "Purchase Order",
            "reference_id": po_ref.id,
            "amount": 0,
            "status": "Pending Invoice",
            "notes": f"Finance placeholder for {payload.item}",
            "created_at": utc_now(),
        }
    )
    return {"message": "Purchase order generated", "purchase_order_id": po_ref.id}


@app.get("/api/purchase-orders")
def list_purchase_orders():
    docs = db.collection("purchase_orders").stream()
    return {"purchase_orders": [serialize_document(doc) for doc in docs]}


@app.post("/api/inventory")
def create_inventory_item(payload: InventoryPayload):
    _, item_ref = db.collection("inventory_items").add(
        {
            **payload.model_dump(),
            "created_at": utc_now(),
        }
    )
    return {"message": "Inventory item created", "inventory_id": item_ref.id}


@app.get("/api/inventory")
def list_inventory():
    docs = db.collection("inventory_items").stream()
    return {"inventory": [serialize_document(doc) for doc in docs]}


@app.post("/api/finance-records")
def create_finance_record(payload: FinanceRecordPayload):
    _, record_ref = db.collection("finance_records").add(
        {
            **payload.model_dump(),
            "created_at": utc_now(),
        }
    )
    return {"message": "Finance record created", "finance_record_id": record_ref.id}


@app.get("/api/finance-records")
def list_finance_records():
    docs = db.collection("finance_records").stream()
    return {"records": [serialize_document(doc) for doc in docs]}


@app.get("/api/dashboard/summary")
def dashboard_summary():
    vendor_count = sum(1 for _ in db.collection("vendors").stream())
    rfq_count = sum(1 for _ in db.collection("rfqs").stream())
    quote_count = sum(1 for _ in db.collection("quotes").stream())
    po_count = sum(1 for _ in db.collection("purchase_orders").stream())
    inventory_count = sum(1 for _ in db.collection("inventory_items").stream())
    finance_count = sum(1 for _ in db.collection("finance_records").stream())

    return {
        "kpis": {
            "vendors": vendor_count,
            "rfqs": rfq_count,
            "quotes": quote_count,
            "purchase_orders": po_count,
            "inventory_items": inventory_count,
            "finance_records": finance_count,
        },
        "insights": [
            "Recommended MVP path: RFQ creation, quote analysis, vendor selection, and PO generation.",
            "Inventory and finance modules are connected as downstream lifecycle components.",
            "Post-order vendor ratings create a feedback loop that improves future recommendations.",
        ],
    }


def collection_docs(name: str) -> list[dict[str, Any]]:
    return [serialize_document(doc) for doc in db.collection(name).stream()]


def format_currency(value: float | int) -> str:
    return f"${value:,.2f}"


def top_rated_vendors(vendors: list[dict[str, Any]], limit: int = 3) -> list[dict[str, Any]]:
    return sorted(
        vendors,
        key=lambda vendor: (float(vendor.get("rating", 0) or 0), vendor.get("name", "")),
        reverse=True,
    )[:limit]


def recent_rfqs(rfqs: list[dict[str, Any]], limit: int = 3) -> list[dict[str, Any]]:
    return sorted(rfqs, key=lambda rfq: rfq.get("created_at", ""), reverse=True)[:limit]


def chatbot_response(message: str) -> str:
    normalized = re.sub(r"\s+", " ", message.strip().lower())
    if not normalized:
        return "Ask me about RFQs, vendors, quotes, purchase orders, inventory, finance, or how to use this platform."

    vendors = collection_docs("vendors")
    rfqs = collection_docs("rfqs")
    quotes = collection_docs("quotes")
    purchase_orders = collection_docs("purchase_orders")
    inventory_items = collection_docs("inventory_items")
    finance_records = collection_docs("finance_records")

    dashboard = {
        "vendors": len(vendors),
        "rfqs": len(rfqs),
        "quotes": len(quotes),
        "purchase_orders": len(purchase_orders),
        "inventory_items": len(inventory_items),
        "finance_records": len(finance_records),
    }

    if any(word in normalized for word in {"hello", "hi", "hey"}):
        return (
            "Hello. I can help you review procurement activity, explain the workspace, "
            "or summarize vendors, RFQs, purchase orders, inventory, and finance records."
        )

    if any(word in normalized for word in {"help", "what can you do", "how do i use", "how to use"}):
        return (
            "You can ask things like: 'summarize the dashboard', 'show recent rfqs', "
            "'who are the top vendors', 'how many purchase orders do we have', "
            "or 'what should I do next in the workflow'."
        )

    if "dashboard" in normalized or "summary" in normalized or "overview" in normalized:
        return (
            f"Current dashboard summary: {dashboard['vendors']} vendors, {dashboard['rfqs']} RFQs, "
            f"{dashboard['quotes']} quotes, {dashboard['purchase_orders']} purchase orders, "
            f"{dashboard['inventory_items']} inventory items, and {dashboard['finance_records']} finance records."
        )

    if "vendor" in normalized and any(word in normalized for word in {"top", "best", "rating", "rated"}):
        ranked = top_rated_vendors(vendors)
        if not ranked:
            return "There are no vendors yet. Register vendors first so I can compare ratings and performance."
        vendor_lines = [
            f"{vendor.get('name', 'Unknown')} ({vendor.get('domain', 'n/a')}) rating {float(vendor.get('rating', 0) or 0):.2f}"
            for vendor in ranked
        ]
        return "Top rated vendors right now: " + "; ".join(vendor_lines) + "."

    if "vendor" in normalized:
        if not vendors:
            return "There are no vendors in the system yet."
        sample = "; ".join(
            f"{vendor.get('name', 'Unknown')} in {vendor.get('domain', 'n/a')}"
            for vendor in vendors[:5]
        )
        return f"There are {len(vendors)} vendors registered. Sample vendors: {sample}."

    if "rfq" in normalized:
        if not rfqs:
            return "There are no RFQs yet. A company can create one from the RFQ Management card in the workspace."
        latest = recent_rfqs(rfqs)
        details = "; ".join(
            f"{rfq.get('title', 'Untitled')} [{rfq.get('status', 'Unknown')}] for {rfq.get('item', 'item')}"
            for rfq in latest
        )
        return f"There are {len(rfqs)} RFQs in the system. Most recent RFQs: {details}."

    if "quote" in normalized:
        if not quotes:
            return "No quotes have been submitted yet. Vendors can respond from the quote form after an RFQ is created."
        return f"There are {len(quotes)} submitted quotes. You can open the AI analysis section to compare quotes for a selected RFQ."

    if "purchase order" in normalized or "po" in normalized:
        if not purchase_orders:
            return "There are no purchase orders yet. Generate one after reviewing quotes and choosing a vendor."
        recent = "; ".join(
            f"{po.get('id')} for RFQ {po.get('rfq_id', 'n/a')} with vendor {po.get('vendor_id', 'n/a')}"
            for po in purchase_orders[:3]
        )
        return f"There are {len(purchase_orders)} purchase orders. Recent records: {recent}."

    if "inventory" in normalized or "stock" in normalized:
        if not inventory_items:
            return "Inventory is empty right now. Add items after purchase orders or inbound movements are confirmed."
        low_stock = [
            item for item in inventory_items
            if int(item.get("quantity_on_hand", 0) or 0) <= int(item.get("reorder_level", 0) or 0)
        ]
        if low_stock:
            names = "; ".join(
                f"{item.get('item_name', item.get('sku', 'Unknown'))} stock {item.get('quantity_on_hand', 0)}"
                for item in low_stock[:4]
            )
            return f"There are {len(inventory_items)} inventory items. Low-stock or reorder items include: {names}."
        return f"There are {len(inventory_items)} inventory items and none are currently at or below reorder level."

    if "finance" in normalized or "invoice" in normalized or "payment" in normalized:
        if not finance_records:
            return "There are no finance records yet. Finance entries are created manually or alongside purchase order flow."
        total_amount = sum(float(record.get("amount", 0) or 0) for record in finance_records)
        pending = sum(1 for record in finance_records if str(record.get("status", "")).lower() != "paid")
        return (
            f"There are {len(finance_records)} finance records totaling {format_currency(total_amount)}. "
            f"{pending} records are still not marked as paid."
        )

    if any(word in normalized for word in {"next step", "workflow", "what next", "recommend"}):
        if not rfqs:
            return "Best next step: create an RFQ first. After that, collect vendor quotes, run AI analysis, generate a purchase order, then update inventory and finance."
        if rfqs and not quotes:
            return "Best next step: collect vendor quotes for your RFQs so the AI comparison module can recommend a supplier."
        if quotes and not purchase_orders:
            return "Best next step: run AI quote analysis on an RFQ, then generate a purchase order for the selected vendor."
        return "Best next step: keep inventory, finance records, and vendor ratings updated so future recommendations improve."

    return (
        "I can help with procurement workflow questions and live system summaries. "
        "Try asking about dashboard metrics, recent RFQs, vendor ratings, purchase orders, inventory, or finance."
    )


def build_chatbot_context() -> dict[str, Any]:
    vendors = collection_docs("vendors")
    rfqs = collection_docs("rfqs")
    quotes = collection_docs("quotes")
    purchase_orders = collection_docs("purchase_orders")
    inventory_items = collection_docs("inventory_items")
    finance_records = collection_docs("finance_records")

    return {
        "dashboard": {
            "vendors": len(vendors),
            "rfqs": len(rfqs),
            "quotes": len(quotes),
            "purchase_orders": len(purchase_orders),
            "inventory_items": len(inventory_items),
            "finance_records": len(finance_records),
        },
        "recent_rfqs": recent_rfqs(rfqs, limit=5),
        "top_vendors": top_rated_vendors(vendors, limit=5),
        "recent_purchase_orders": purchase_orders[:5],
        "inventory_alerts": [
            item for item in inventory_items
            if int(item.get("quantity_on_hand", 0) or 0) <= int(item.get("reorder_level", 0) or 0)
        ][:5],
        "recent_finance_records": finance_records[:5],
    }


def generate_openai_reply(message: str, history: list[ChatMessage]) -> str | None:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key or OpenAI is None:
        return None

    client = OpenAI(api_key=api_key)
    context = build_chatbot_context()

    instructions = (
        "You are a procurement assistant inside an ERP web app. "
        "Answer clearly and briefly. Use the provided business context and live data summary. "
        "If the user asks for actions the app supports, explain the correct workflow in the current product. "
        "Do not invent records or IDs that are not present in context. "
        "If data is missing, say that directly."
    )

    conversation = [
        {
            "role": "system",
            "content": [
                {"type": "input_text", "text": instructions},
                {
                    "type": "input_text",
                    "text": f"Live procurement context:\n{context}",
                },
            ],
        }
    ]

    for item in history[-8:]:
        role = "assistant" if item.role == "assistant" else "user"
        conversation.append(
            {
                "role": role,
                "content": [{"type": "input_text", "text": item.content}],
            }
        )

    conversation.append(
        {
            "role": "user",
            "content": [{"type": "input_text", "text": message}],
        }
    )

    response = client.responses.create(
        model=OPENAI_MODEL,
        reasoning={"effort": "low"},
        input=conversation,
    )
    return response.output_text.strip()


@app.post("/api/chatbot")
def chat_with_assistant(payload: ChatRequest):
    reply = None
    try:
        reply = generate_openai_reply(payload.message, payload.history)
    except Exception:
        reply = None

    return {
        "reply": reply or chatbot_response(payload.message),
        "provider": "openai" if reply else "local",
        "model": OPENAI_MODEL if reply else None,
        "timestamp": utc_now(),
    }


@app.get("/{full_path:path}")
def serve_frontend(full_path: str):
    index_file = DIST_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {
        "message": "Frontend build not found. Run the Vite frontend and build it when ready.",
        "path": full_path,
    }
